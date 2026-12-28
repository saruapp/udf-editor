import { isHistoryTransaction } from '@tiptap/pm/history';
import type { Node } from '@tiptap/pm/model';
import { type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { Editor } from '@tiptap/react';
import { expandUdfTabStops } from 'js-udf-tools/browser';
import {
  FlowChange,
  bodyBlocks,
  canContinue,
  firstText,
  isFiller,
  isList,
  isPageDecoration,
  isTable,
  isTextBlock,
  pagePosition,
  pullBlock,
  pushBlocks,
  syncColumnWidths,
  type BodyBlock,
  type CellCut,
} from './editor-flow';
import {
  lineFits,
  pageLimits,
  singleLineFits,
  snapTextSplitIndex,
  type PageLimits,
} from './editor-pagination';
import { inlineMargin } from './editor-line-height';

/** Paragrafın ekrandaki ölçüsü (görsel px). */
interface TextBox {
  /** Yazının üstü ve altı; paragraf boşlukları dışında. */
  top: number;
  bottom: number;
  above: number;
  below: number;
  firstLine: number;
  single: boolean;
}

interface PageBox {
  node: Node;
  pos: number;
  scale: number;
  body: BodyBlock[];
  limits: PageLimits;
}

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * Sayfanın ekrandaki küçültme oranı. `offsetWidth` tam piksele yuvarlandığı
 * için kullanılmaz; sayfa boyunca yarım punto kayardı.
 */
function scaleOf(element: HTMLElement): number {
  const width = px(getComputedStyle(element).width);
  return width > 0 ? element.getBoundingClientRect().width / width : 1;
}

function measurePage(view: EditorView, index: number): PageBox | null {
  const doc = view.state.doc;
  const pos = pagePosition(doc, index);
  const element = view.nodeDOM(pos);
  if (!(element instanceof HTMLElement)) return null;
  const node = doc.child(index);
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const scale = scaleOf(element);
  let top = rect.top + px(style.paddingTop) * scale;
  let bottom = rect.top + (px(style.height) - px(style.paddingBottom)) * scale;
  // Üst bilgi gövdeyi iter, alt bilgi sayfanın altında durur ve gövdeyi kısaltır.
  node.forEach((child, offset) => {
    if (!isPageDecoration(child)) return;
    const box = view.nodeDOM(pos + 1 + offset);
    if (!(box instanceof HTMLElement)) return;
    const { top: boxTop, bottom: boxBottom } = box.getBoundingClientRect();
    if (child.type.name === 'documentHeader') top = Math.max(top, boxBottom);
    else bottom = Math.min(bottom, boxTop);
  });
  return {
    node,
    pos,
    scale,
    body: bodyBlocks(node, pos),
    limits: pageLimits(
      { top: rect.top, bottom: rect.top + px(style.height) * scale },
      { top, bottom },
      (scale * 96) / 72,
    ),
  };
}

/** Satır yerleşimini belirleyen içerik: metinler ve belge resimleri. */
function lineContentWalker(element: HTMLElement): TreeWalker {
  return document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    (node) =>
      node.nodeType === window.Node.TEXT_NODE ||
      (node instanceof HTMLImageElement && !node.classList.contains('ProseMirror-separator'))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_SKIP,
  );
}

/**
 * Paragrafın sayfaya sığan son satırının ardındaki belge konumu. İlk satır da
 * sığmıyorsa `null`; paragraf o zaman bütün olarak taşınır.
 */
function splitPosition(
  view: EditorView,
  element: HTMLElement,
  nodeStart: number,
  nodeSize: number,
  { limits, scale }: PageBox,
): number | null {
  const walker = lineContentWalker(element);
  const range = document.createRange();
  const inside = (pos: number) =>
    pos > nodeStart + 1 && pos < nodeStart + nodeSize - 1 ? pos : null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof HTMLImageElement) {
      if (lineFits(node.getBoundingClientRect().bottom, limits)) continue;
      // Taşan resim bölünmez: paragraf resmin önünden ayrılır.
      const box = node.closest('[data-resize-container]') ?? node;
      const parent = box.parentNode as HTMLElement;
      const at = Array.from(parent.childNodes).indexOf(box as ChildNode);
      return inside(view.posAtDOM(parent, at));
    }
    const current = node as Text;
    const text = current.data;
    if (text.length === 0) continue;
    // Harfin kutusu satırdan kısadır; altındaki satır payı da sayfaya sığmalıdır.
    const lineHeight =
      px(getComputedStyle(current.parentElement ?? element).lineHeight) * scale;
    const fits = (at: number) => {
      range.setStart(current, at);
      range.setEnd(current, at + 1);
      const rect = range.getBoundingClientRect();
      return lineFits(
        rect.bottom + (lineHeight > 0 ? (lineHeight - rect.height) / 2 : 0),
        limits,
      );
    };
    if (fits(text.length - 1)) continue;
    // İlk taşan satırın ilk karakterini ikili aramayla bul.
    let low = 0;
    let high = text.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (fits(mid)) low = mid + 1;
      else high = mid;
    }
    return inside(view.posAtDOM(current, snapTextSplitIndex(text, low)));
  }
  return null;
}

/**
 * Paragrafın ilk satır yüksekliği (görsel px).
 *
 * CSS `line-height` ile ilk satırdaki yazı ve resimlerin yüksekliğinin büyüğü;
 * karışık puntolu paragrafta satır yüksekliğini yazıların kendisi taşır
 * (`editor-line-height.ts`). Resim sayılmazsa sığmayan resimli paragraf iki
 * sayfa arasında gidip gelir.
 */
function firstLineHeight(element: HTMLElement, scale: number): number {
  const pitch = px(getComputedStyle(element).lineHeight) * scale;
  const range = document.createRange();
  const walker = lineContentWalker(element);
  let line: { top: number; bottom: number } | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let { top, bottom } = { top: 0, bottom: 0 };
    if (node instanceof HTMLImageElement) {
      ({ top, bottom } = node.getBoundingClientRect());
    } else {
      if ((node as Text).data.length === 0) continue;
      range.setStart(node, 0);
      range.setEnd(node, 1);
      const glyph = range.getBoundingClientRect();
      const own = px(getComputedStyle(node.parentElement ?? element).lineHeight);
      const extra = own > 0 ? (own * scale - glyph.height) / 2 : 0;
      top = glyph.top - extra;
      bottom = glyph.bottom + extra;
    }
    if (!line) line = { top, bottom };
    else if (top < line.bottom - 1 && bottom > line.top + 1) {
      line = { top: Math.min(line.top, top), bottom: Math.max(line.bottom, bottom) };
    } else break;
  }
  return Math.max(pitch, line ? line.bottom - line.top : 0);
}

function measureText(element: HTMLElement, scale: number): TextBox {
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const paddingTop = px(style.paddingTop) * scale;
  const paddingBottom = px(style.paddingBottom) * scale;
  const top = rect.top + paddingTop;
  const bottom = rect.bottom - paddingBottom;
  const firstLine = firstLineHeight(element, scale) || bottom - top;
  return {
    top,
    bottom,
    above: paddingTop + px(style.marginTop) * scale,
    below: paddingBottom + px(style.marginBottom) * scale,
    firstLine,
    single: bottom - top < firstLine * 1.3,
  };
}

const CSS_UNITS: Record<string, number> = { pt: 1, px: 0.75, cm: 72 / 2.54, mm: 7.2 / 2.54 };

/** Paragrafın kendi yazılı üst boşluğu (pt); yoksa `null`. */
function ownSpaceAbove(node: Node): number | null {
  const value =
    (node.attrs.spaceBefore as string | null) ??
    inlineMargin(String(node.attrs.style ?? ''), 'top');
  const match = /^\s*([\d.]+)(pt|px|cm|mm)\s*$/.exec(value ?? '');
  return match ? Number(match[1]) * CSS_UNITS[match[2]] : null;
}

/** Üst boşluğu önceki sayfada kaldığı için çizilmeyen paragrafın o boşluğu (görsel px). */
function hiddenSpaceAbove(page: PageBox, text: Node): number {
  const stored = page.node.attrs.spaceLeft as number | null;
  if (!stored || firstText(page.body[0]?.node) !== text) return 0;
  return ((ownSpaceAbove(text) ?? stored) * page.scale * 96) / 72;
}

const elementAt = (view: EditorView, pos: number) => view.nodeDOM(pos) as HTMLElement;

/** Hücredeki yazının altı; hücrenin kendisi satırın en uzunu kadar yüksektir. */
function blockBottom(view: EditorView, node: Node, pos: number, scale: number): number {
  const element = elementAt(view, pos);
  return isTextBlock(node)
    ? measureText(element, scale).bottom
    : element.getBoundingClientRect().bottom;
}

const hasRowSpan = (table: Node) =>
  table.children.some((row) => row.children.some((cell) => Number(cell.attrs.rowspan) > 1));

/** Bloğun sayfa sonunda ayrıldığı yer: bütünü gider, içinden bölünür ya da sığar. */
type Break = 'whole' | ((change: FlowChange) => void) | null;

function breakText(
  view: EditorView,
  { node, pos }: { node: Node; pos: number },
  page: PageBox,
  continued: boolean,
): number | 'whole' | null {
  const { limits, scale } = page;
  const element = elementAt(view, pos);
  const box = measureText(element, scale);
  if (box.single && !continued) return singleLineFits(box, limits) ? null : 'whole';
  if (lineFits(box.bottom, limits)) return null;
  return splitPosition(view, element, pos, node.nodeSize, page) ?? 'whole';
}

function breakList(
  view: EditorView,
  { node: list, pos: listPos }: BodyBlock,
  page: PageBox,
  continued: boolean,
): Break {
  const leaves: { node: Node; pos: number }[] = [];
  list.descendants((node, offset) => {
    if (!node.isTextblock && !isTable(node)) return true;
    leaves.push({ node, pos: listPos + 1 + offset });
    return false;
  });
  for (let index = 0; index < leaves.length; index += 1) {
    const leaf = leaves[index];
    const next = leaves[index + 1]?.node;
    const at = isTextBlock(leaf.node)
      ? breakText(
          view,
          leaf,
          page,
          next ? next.attrs.continuation === true : continued,
        )
      : lineFits(blockBottom(view, leaf.node, leaf.pos, page.scale), page.limits)
        ? null
        : 'whole';
    if (at === null) continue;
    if (at !== 'whole') return (change) => change.split(at);
    // Paragraf maddenin başındaysa madde, madde listenin başındaysa liste gider.
    let boundary = leaf.pos;
    for (;;) {
      const $pos = view.state.doc.resolve(boundary);
      if ($pos.depth < 2) return 'whole';
      if ($pos.parentOffset > 0) break;
      boundary = $pos.before();
    }
    return (change) => change.split(boundary);
  }
  return null;
}

/** Hücrenin bu sayfada kalan kısmı. */
function cutCell(view: EditorView, cell: Node, cellPos: number, page: PageBox): CellCut {
  let pos = cellPos + 1;
  for (let index = 0; index < cell.childCount; index += 1) {
    const block = cell.child(index);
    if (!lineFits(blockBottom(view, block, pos, page.scale), page.limits)) {
      const at = isTextBlock(block)
        ? splitPosition(view, elementAt(view, pos), pos, block.nodeSize, page)
        : null;
      return { keep: index, offset: at === null ? null : at - pos - 1 };
    }
    pos += block.nodeSize;
  }
  return { keep: cell.childCount, offset: null };
}

function breakTable(view: EditorView, { node: table, pos }: BodyBlock, page: PageBox): Break {
  if (hasRowSpan(table)) {
    const { bottom } = elementAt(view, pos).getBoundingClientRect();
    return lineFits(bottom, page.limits) ? null : 'whole';
  }
  let rowPos = pos + 1;
  for (let index = 0; index < table.childCount; index += 1) {
    const row = table.child(index);
    const cuts: CellCut[] = [];
    row.forEach((cell, offset) => {
      cuts.push(cutCell(view, cell, rowPos + 1 + offset, page));
    });
    if (cuts.some((cut, cell) => cut.keep < row.child(cell).childCount)) {
      const at = rowPos;
      if (cuts.some((cut) => cut.keep > 0 || cut.offset !== null)) {
        return (change) => change.splitRow(at, cuts);
      }
      return index === 0 ? 'whole' : (change) => change.split(at);
    }
    rowPos += row.nodeSize;
  }
  return null;
}

function breakBlock(
  view: EditorView,
  block: BodyBlock,
  page: PageBox,
  next: Node | null | undefined,
): Break {
  const { node, pos } = block;
  const continued = canContinue(node, next) && firstText(next)?.attrs.continuation === true;
  if (isTextBlock(node)) {
    const at = breakText(view, block, page, continued);
    return typeof at === 'number' ? (change) => change.split(at) : at;
  }
  if (isList(node)) return breakList(view, block, page, continued);
  if (isTable(node)) return breakTable(view, block, page);
  const element = elementAt(view, pos);
  return lineFits(element.getBoundingClientRect().bottom, page.limits) ? null : 'whole';
}

/** Sayfadaki son bloğun altı; altındaki boşluk içindedir. */
function bodyBottom(view: EditorView, page: PageBox): number {
  const last = page.body[page.body.length - 1];
  if (!last) return page.limits.top;
  const element = elementAt(view, last.pos);
  return (
    element.getBoundingClientRect().bottom +
    px(getComputedStyle(element).marginBottom) * page.scale
  );
}

/** Sonraki sayfanın ilk bloğundan bu sayfaya en az bir satır sığıyor mu? */
function canPull(
  view: EditorView,
  page: PageBox,
  next: PageBox,
  afterNext: Node | null | undefined,
): boolean {
  const { limits, scale } = page;
  const [block, following] = next.body;
  const last = page.body[page.body.length - 1];
  const bottom = bodyBottom(view, page);
  const joins = canContinue(last?.node, block.node);

  /** `leaf` paragrafı yazının `top` hizasından başlarsa sığar mı? */
  const starts = (node: Node, pos: number, top: number, continued: boolean) => {
    const box = measureText(elementAt(view, pos), next.scale);
    const start = top + box.above + hiddenSpaceAbove(next, node);
    if (!box.single || continued) return lineFits(start + box.firstLine, limits, true);
    return singleLineFits(
      { top: start, bottom: start + box.bottom - box.top, below: box.below },
      limits,
      true,
    );
  };
  /** Bölünen paragrafın devamı, önceki parçanın son satırının altından sürer. */
  const resumes = (pos: number, upperBottom: number) =>
    lineFits(upperBottom + firstLineHeight(elementAt(view, pos), next.scale), limits, true);
  const cellTexts = (row: Node, rowPos: number) => {
    const cells: { cell: Node; pos: number }[] = [];
    row.forEach((cell, offset) => cells.push({ cell, pos: rowPos + 1 + offset }));
    return cells;
  };

  if (isTextBlock(block.node)) {
    if (joins) return resumes(block.pos, measureText(elementAt(view, last.pos), scale).bottom);
    const after = following?.node ?? afterNext;
    return starts(block.node, block.pos, bottom, canContinue(block.node, after));
  }

  if (isList(block.node)) {
    const leaves: { node: Node; pos: number }[] = [];
    block.node.descendants((node, offset) => {
      if (leaves.length < 2 && node.isTextblock) {
        leaves.push({ node, pos: block.pos + 1 + offset });
      }
      return leaves.length < 2;
    });
    // Bölünen maddenin boş bırakılan paragrafı satır sayılmaz.
    const leaf = isFiller(leaves[0]?.node) ? leaves[1] : leaves[0];
    if (!leaf) return false;
    if (joins && leaf.node.attrs.continuation === true) {
      let upper: { node: Node; pos: number } | null = null;
      last.node.descendants((node, offset) => {
        if (node.isTextblock) upper = { node, pos: last.pos + 1 + offset };
        return !node.isTextblock;
      });
      if (!upper) return false;
      const { pos } = upper as { node: Node; pos: number };
      return resumes(leaf.pos, measureText(elementAt(view, pos), scale).bottom);
    }
    const after = leaves[leaves.indexOf(leaf) + 1]?.node ?? firstText(following?.node ?? afterNext);
    return starts(leaf.node, leaf.pos, bottom, after?.attrs.continuation === true);
  }

  if (isTable(block.node) && !hasRowSpan(block.node)) {
    const row = block.node.firstChild!;
    const cells = cellTexts(row, block.pos + 1);
    const upperRow = joins ? last.node.lastChild! : null;
    const continues =
      upperRow && canContinue(upperRow, row) && upperRow.childCount === row.childCount;
    const upperCells = continues
      ? cellTexts(upperRow, last.pos + last.node.nodeSize - 1 - upperRow.nodeSize)
      : null;
    return cells.some(({ cell, pos }, index) => {
      const first = cell.firstChild!;
      if (isFiller(first)) return false;
      const box = isTextBlock(first)
        ? measureText(elementAt(view, pos + 1), next.scale)
        : null;
      const height = box
        ? box.firstLine
        : elementAt(view, pos + 1).getBoundingClientRect().height;
      let from = bottom;
      if (upperCells) {
        const upper = upperCells[index];
        const lastBlock = upper.cell.lastChild!;
        const lastPos = upper.pos + upper.cell.nodeSize - 1 - lastBlock.nodeSize;
        if (isFiller(lastBlock)) {
          from = elementAt(view, upper.pos).getBoundingClientRect().top;
        } else if (first.attrs.continuation === true) {
          return lineFits(blockBottom(view, lastBlock, lastPos, scale) + height, limits, true);
        } else from = elementAt(view, lastPos).getBoundingClientRect().bottom;
      }
      return lineFits(from + (box?.above ?? 0) + height, limits, true);
    });
  }

  const { height } = elementAt(view, block.pos).getBoundingClientRect();
  return lineFits(bottom + height, limits, true);
}

/**
 * Sayfalama adımını kullanıcının işlemine bağlar: Ctrl+Z ikisini birlikte geri
 * alır. İlk yüklemede kullanıcı işlemi yoktur, geçmişe yazılmaz. Geri almanın
 * ardından da yazılmaz: yalnız öbür yığına eklenir, sıradaki geri almanın
 * konumları kayardı.
 */
function tag(tr: Transaction, source: Transaction | null): Transaction {
  return isTracked(source)
    ? tr.setMeta('appendedTransaction', source)
    : tr.setMeta('addToHistory', false);
}

const isTracked = (source: Transaction | null): boolean =>
  source !== null && !isHistoryTransaction(source);

/** Bir sayfada en çok bu kadar tur; ölçüler çelişirse sonsuza dek sürmesin. */
const MAX_TURNS = 60;

/**
 * Belgeyi UYAP'ın böldüğü yerlerden A4 sayfalara dağıtır (UDF_EDITOR.md §23).
 *
 * Her sayfa sırayla doldurulur: sığmayan satırlar sonraki sayfaya geçer, yer
 * kaldıysa sonraki sayfadan çekilir. "Yeni sayfa" sınırına dokunulmaz. Üst ve
 * alt bilgi ilk sayfadan ötekilere kopyalanır.
 *
 * @returns Geçmişe yazılmayan bir adımda tablo satırı yeniden yazıldıysa `true`.
 *   Önceki işlemlerin geri alınması o hücreleri bulamaz; geçmiş silinmelidir.
 */
export function paginatePages(editor: Editor, source: Transaction | null = null): boolean {
  const { view } = editor;
  let rewritten = false;
  const dispatch = (change: FlowChange) => {
    rewritten ||= change.rewritten;
    view.dispatch(tag(change.keepSelection(view.state.selection), source));
  };

  if (source?.docChanged) {
    let changedAt: number | null = null;
    source.mapping.maps.forEach((map, index) =>
      map.forEach((_from, _to, start) => {
        changedAt ??= source.mapping.slice(index + 1).map(start);
      }),
    );
    const widths = changedAt === null ? null : syncColumnWidths(view.state, changedAt);
    if (widths) view.dispatch(tag(widths, source));
  }

  // Sekmeler gerçek genişliğine açılmadan ölçülen satır sonradan alta kayar ve
  // sayfa taşar; bu yüzden önce sekmeler açılır.
  expandUdfTabStops(view.dom);
  const redraw = (index: number) => {
    for (const at of [index, index + 1]) {
      const { doc } = view.state;
      const element = at < doc.childCount ? view.nodeDOM(pagePosition(doc, at)) : null;
      if (element instanceof HTMLElement) expandUdfTabStops(element);
    }
  };

  for (let index = 0; index < view.state.doc.childCount; index += 1) {
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      if (!fillPage(view, index, dispatch)) break;
      redraw(index);
    }
    settleSpace(view, index, source);
  }
  removeEmptyPages(view, source);
  copyDecorations(view, source);
  return rewritten && !isTracked(source);
}

/** Sayfayı bir adım düzeltir; yapılacak bir şey yoksa `false`. */
function fillPage(
  view: EditorView,
  index: number,
  dispatch: (change: FlowChange) => void,
): boolean {
  const { doc } = view.state;
  const page = measurePage(view, index);
  if (!page) return false;
  const nextPage = index + 1 < doc.childCount ? doc.child(index + 1) : null;
  const flowsOn = nextPage !== null && nextPage.attrs.manualBreak !== true;
  const nextFirst = flowsOn
    ? bodyBlocks(nextPage, pagePosition(doc, index + 1))[0]?.node
    : null;

  for (let at = 0; at < page.body.length; at += 1) {
    const block = page.body[at];
    const breaks = breakBlock(view, block, page, page.body[at + 1]?.node ?? nextFirst);
    if (breaks === null) continue;
    const change = new FlowChange(view.state.tr);
    if (breaks === 'whole') {
      // Boş sayfaya da sığmayan blok (tam sayfa resim) yerinde kalır.
      const from = at === 0 ? page.body[1] : block;
      if (!from) return false;
      pushBlocks(change, index, from.index);
    } else {
      breaks(change);
      pushBlocks(change, index, block.index + 1);
    }
    dispatch(change);
    return true;
  }

  if (!flowsOn) return false;
  const next = measurePage(view, index + 1);
  if (!next || next.body.length === 0) return false;
  const afterPage = index + 2 < doc.childCount ? doc.child(index + 2) : null;
  const afterNext =
    afterPage && afterPage.attrs.manualBreak !== true
      ? bodyBlocks(afterPage, 0)[0]?.node
      : null;
  if (!canPull(view, page, next, afterNext)) return false;
  const change = new FlowChange(view.state.tr);
  pullBlock(change, index);
  dispatch(change);
  return true;
}

/**
 * Sonraki sayfanın ilk paragrafının bu sayfada kalan üst boşluğu (pt).
 *
 * UYAP çok satırlı paragrafı satır satır dizer: üst boşluğu sayfaya sığıp ilk
 * satırı sığmadıysa boşluk burada kalır, paragraf sonraki sayfanın en üstünden
 * başlar. Tek satırlık paragraf boşluğuyla birlikte gider (UDF_EDITOR.md §23).
 */
function spaceLeftAbove(view: EditorView, page: PageBox, next: PageBox): number | null {
  const [block, following] = next.body;
  if (next.node.attrs.manualBreak || !block || page.body.length === 0) return null;
  if (!isTextBlock(block.node) && !isList(block.node)) return null;
  const text = firstText(block.node);
  if (!text || text.attrs.continuation || isFiller(text)) return null;
  let pos = block.pos;
  if (text !== block.node) {
    block.node.descendants((node, offset) => {
      if (node === text) pos = block.pos + 1 + offset;
      return pos === block.pos;
    });
  }
  const box = measureText(elementAt(view, pos), next.scale);
  if (box.single && !canContinue(block.node, following?.node)) {
    const { doc } = view.state;
    const after = following ? null : doc.maybeChild(doc.children.indexOf(next.node) + 1);
    if (!after || !canContinue(block.node, bodyBlocks(after, 0)[0]?.node)) return null;
  }
  const above = box.above + hiddenSpaceAbove(next, text);
  if (above < 0.5 * page.limits.pt) return null;
  if (!lineFits(bodyBottom(view, page) + above, page.limits)) return null;
  return Math.round((above / page.limits.pt) * 100) / 100;
}

/** Sayfa dolunca sonraki sayfanın başındaki boşluğu ayarlar. */
function settleSpace(view: EditorView, index: number, source: Transaction | null): void {
  const page = measurePage(view, index);
  const next = index + 1 < view.state.doc.childCount ? measurePage(view, index + 1) : null;
  if (!page || !next) return;
  const spaceLeft = spaceLeftAbove(view, page, next);
  if (spaceLeft === (next.node.attrs.spaceLeft ?? null)) return;
  const { tr } = view.state;
  tr.setNodeMarkup(next.pos, undefined, { ...next.node.attrs, spaceLeft });
  view.dispatch(tag(tr, source));
}

/** Gövdesi olmayan (yalnız üst/alt bilgi kalmış) sayfaları temizler. */
function removeEmptyPages(view: EditorView, source: Transaction | null): void {
  const { doc, tr } = view.state;
  for (let index = doc.childCount - 1; index >= 0; index -= 1) {
    const pos = pagePosition(doc, index);
    const page = doc.child(index);
    if (bodyBlocks(page, pos).length === 0 && tr.doc.childCount > 1) {
      tr.delete(pos, pos + page.nodeSize);
    }
  }
  if (tr.docChanged) view.dispatch(tag(tr, source));
}

/** İlk sayfadaki üst/alt bilgiyi eksik sayfalara kopyalar. */
function copyDecorations(view: EditorView, source: Transaction | null): void {
  const { doc, tr } = view.state;
  const first = doc.firstChild!;
  const header = first.firstChild?.type.name === 'documentHeader' ? first.firstChild : null;
  const footer = first.lastChild?.type.name === 'documentFooter' ? first.lastChild : null;
  for (let index = doc.childCount - 1; index > 0; index -= 1) {
    const pos = pagePosition(doc, index);
    const page = doc.child(index);
    if (footer && page.lastChild?.type.name !== 'documentFooter') {
      tr.insert(pos + page.nodeSize - 1, footer);
    }
    if (header && page.firstChild?.type.name !== 'documentHeader') tr.insert(pos + 1, header);
  }
  if (tr.docChanged) view.dispatch(tag(tr, source));
}
