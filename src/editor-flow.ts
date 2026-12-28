import { Fragment, Slice, type Node } from '@tiptap/pm/model';
import {
  NodeSelection,
  TextSelection,
  type EditorState,
  type Selection,
  type Transaction,
} from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { ReplaceStep } from '@tiptap/pm/transform';

/**
 * Sayfa sonunda bölünen bloklar (docs/UDF_EDITOR.md §23).
 *
 * UYAP uzun paragrafı, listeyi ve tabloyu satırın sığmadığı yerden böler. Bizde
 * her sayfa ayrı bir düğüm olduğu için blok iki düğüme ayrılır; ikinci parça
 * `continuation` işareti taşır. Parçalar yan yana gelince ve dosyaya yazarken
 * yeniden tek blok olur. Burada yalnız belge değişir, ölçüm
 * `editor-paginate.ts` içindedir.
 */

export const isTextBlock = (node: Node | null | undefined): boolean =>
  node?.type.name === 'paragraph' || node?.type.name === 'heading';
export const isList = (node: Node | null | undefined): boolean =>
  node?.type.name === 'bulletList' || node?.type.name === 'orderedList';
export const isTable = (node: Node | null | undefined): boolean =>
  node?.type.name === 'table';
export const isPageDecoration = (node: Node) =>
  /^document(?:Header|Footer)$/.test(node.type.name);

/** Parçanın boş kalan hücresini ya da maddesini dolduran, yazısı olmayan paragraf. */
export const isFiller = (node: Node | null | undefined): boolean =>
  node?.attrs.filler === true && node.content.size === 0;

const fillerOf = (node: Node) =>
  node.type.schema.nodes.paragraph.create({ filler: true });

/** Eski yazının (`node` içinde `from`–`to`) yeni belgedeki yeri. */
interface Moved {
  node: Node;
  from: number;
  to: number;
  pos: number;
  /** Bu yerin geçerli olduğu adım; sonraki adımlar eşlenir. */
  step: number;
}

/** Bir belge değişikliği; imleç yazısıyla birlikte taşınır. */
export class FlowChange {
  private readonly moved: Moved[] = [];

  /** Tablo satırı bölündü ya da birleşti: hücre yazıları silinip yeniden yazıldı. */
  rewritten = false;

  constructor(readonly tr: Transaction) {}

  private track(node: Node, from: number, to: number, pos: number): void {
    this.moved.push({ node, from, to, pos, step: this.tr.steps.length });
  }

  /**
   * Bloğu `pos` konumundan ikiye ayırır. `pos` bir paragrafın içinde, listede
   * iki maddenin ya da tabloda iki satırın arasında olabilir; sayfaya kadar
   * bütün kapsayıcılar bölünür.
   */
  split(pos: number): void {
    const { tr } = this;
    const $pos = tr.doc.resolve(pos);
    const own = $pos.parent;
    const offset = $pos.parentOffset;
    let before = Fragment.empty;
    let after = Fragment.empty;
    let child: Node | null = $pos.nodeAfter;
    for (let depth = $pos.depth; depth >= 2; depth -= 1) {
      const node = $pos.node(depth);
      const attrs: Record<string, unknown> = { ...node.attrs, continuation: true };
      if (node.type.name === 'orderedList') {
        attrs.start = Number(node.attrs.start ?? 1) + $pos.index(depth);
      }
      // Madde paragrafla başlamak zorundadır; içteki liste bölünüyorsa boş kalır.
      if (node.type.name === 'listItem' && isList(child)) {
        after = Fragment.from(fillerOf(node)).append(after);
      }
      before = Fragment.from(node.copy(before));
      after = Fragment.from(node.type.create(attrs, after));
      child = node;
    }
    const open = $pos.depth - 1;
    const slice = new Slice(before.append(after), open, open);
    tr.step(new ReplaceStep(pos, pos, slice, true));
    const lowerPos = pos + before.size - open;
    keepColumnWidths(tr, lowerPos);
    if (own.isTextblock) {
      this.track(own, 0, offset, pos - offset);
      this.track(own, offset, own.content.size, pos + slice.size);
    }
  }

  /**
   * Tablo satırını hücrelerinden böler. `cuts[i]`: hücrenin bu sayfada kalan
   * çocuk sayısı ve varsa bölünen paragrafın içindeki konumu.
   */
  splitRow(rowPos: number, cuts: readonly CellCut[]): void {
    const { tr } = this;
    this.rewritten = true;
    const row = tr.doc.nodeAt(rowPos)!;
    const tails: Node[] = [];
    const heads: { pos: number; cell: Node; content: Node[]; cut: CellCut }[] = [];
    row.forEach((cell, offset, index) => {
      const cut = cuts[index];
      const head: Node[] = [];
      const tail: Node[] = [];
      cell.forEach((block, _offset, blockIndex) => {
        if (blockIndex < cut.keep) head.push(block);
        else if (blockIndex === cut.keep && cut.offset !== null) {
          head.push(block.cut(0, cut.offset));
          tail.push(
            block.type.create(
              { ...block.attrs, continuation: true },
              block.content.cut(cut.offset),
            ),
          );
        } else tail.push(block);
      });
      tails.push(cell.copy(Fragment.from(tail.length ? tail : fillerOf(cell))));
      heads.push({ pos: rowPos + 1 + offset, cell, content: head, cut });
    });
    tr.insert(
      rowPos + row.nodeSize,
      row.type.create({ ...row.attrs, continuation: true }, tails),
    );
    for (const { pos, cell, content, cut } of heads.reverse()) {
      if (cut.keep >= cell.childCount) continue;
      tr.replaceWith(
        pos + 1,
        pos + 1 + cell.content.size,
        content.length ? content : fillerOf(cell),
      );
    }
    // Bölünen paragrafların iki yarısı.
    const newRow = tr.doc.nodeAt(rowPos)!;
    const tailPos = rowPos + newRow.nodeSize;
    row.forEach((cell, _offset, index) => {
      const { keep, offset } = cuts[index];
      if (offset === null) return;
      const block = cell.child(keep);
      this.track(block, 0, offset, blockStart(tr.doc, rowPos, index, keep));
      this.track(block, offset, block.content.size, blockStart(tr.doc, tailPos, index, 0));
    });
    this.split(tailPos);
  }

  /**
   * `pos` sınırındaki iki parçayı birleştirir. Ardındaki blok önündekinin devamı
   * değilse belge değişmez ve `false` döner.
   */
  join(pos: number): boolean {
    const { tr } = this;
    const $pos = tr.doc.resolve(pos);
    const upper = $pos.nodeBefore;
    const lower = $pos.nodeAfter;
    if (!canContinue(upper, lower)) return false;
    if (upper!.type.name === 'tableRow') {
      this.joinRows(pos - upper!.nodeSize, upper!, lower!);
      return true;
    }
    if (lower!.isTextblock) {
      tr.join(pos);
      this.track(upper!, 0, upper!.content.size, pos - 1 - upper!.content.size);
      this.track(lower!, 0, lower!.content.size, pos - 1);
      return true;
    }
    const skipped = lower!.type.name === 'listItem' && isFiller(lower!.firstChild);
    const end = pos + 1 + (skipped ? lower!.firstChild!.nodeSize : 0);
    tr.step(new ReplaceStep(pos - 1, end, Slice.empty, !skipped));
    this.join(pos - 1);
    return true;
  }

  private joinRows(rowPos: number, upper: Node, lower: Node): void {
    const { tr } = this;
    const lowerPos = rowPos + upper.nodeSize;
    if (upper.childCount !== lower.childCount) {
      tr.setNodeMarkup(lowerPos, undefined, { ...lower.attrs, continuation: null });
      return;
    }
    this.rewritten = true;
    tr.delete(lowerPos, lowerPos + lower.nodeSize);
    const joined: { index: number; keep: number; head: Node; tail: Node }[] = [];
    let cellPos = lowerPos - 1;
    for (let index = upper.childCount - 1; index >= 0; index -= 1) {
      const cell = upper.child(index);
      cellPos -= cell.nodeSize;
      const head = isFiller(cell.lastChild) ? [] : [...cell.children];
      const tail = isFiller(lower.child(index).firstChild)
        ? []
        : [...lower.child(index).children];
      if (tail.length === 0) continue;
      const last = head[head.length - 1];
      if (isTextBlock(tail[0]) && canContinue(last, tail[0])) {
        joined.push({ index, keep: head.length - 1, head: last, tail: tail[0] });
        head[head.length - 1] = last.copy(last.content.append(tail[0].content));
        tail.shift();
      }
      tr.replaceWith(cellPos + 1, cellPos + 1 + cell.content.size, [...head, ...tail]);
    }
    for (const { index, keep, head, tail } of joined) {
      const start = blockStart(tr.doc, rowPos, index, keep);
      this.track(head, 0, head.content.size, start);
      this.track(tail, 0, tail.content.size, start + head.content.size);
    }
  }

  /** Seçimi, bulunduğu yazının yeni yerine koyar. */
  keepSelection(selection: Selection): Transaction {
    const { tr } = this;
    if (selection instanceof CellSelection) {
      const anchor = this.positionOf(selection.$anchorCell.nodeAfter);
      const head = this.positionOf(selection.$headCell.nodeAfter);
      if (anchor !== null && head !== null) {
        tr.setSelection(CellSelection.create(tr.doc, anchor, head) as unknown as Selection);
      }
      return tr;
    }
    const from = this.locate(selection.$anchor.parent, selection.$anchor.parentOffset);
    if (from === null) return tr;
    if (selection instanceof NodeSelection) {
      if (tr.doc.nodeAt(from)?.type === selection.node.type) {
        tr.setSelection(NodeSelection.create(tr.doc, from));
      }
      return tr;
    }
    const to = this.locate(selection.$head.parent, selection.$head.parentOffset);
    if (to !== null && selection instanceof TextSelection) {
      tr.setSelection(TextSelection.create(tr.doc, from, to));
    }
    return tr;
  }

  private locate(parent: Node, offset: number): number | null {
    if (!parent.isTextblock) return null;
    const { tr } = this;
    for (let index = this.moved.length - 1; index >= 0; index -= 1) {
      const { node, from, to, pos, step } = this.moved[index];
      if (node === parent && offset >= from && offset <= to) {
        return tr.mapping.slice(step).map(pos + offset - from);
      }
    }
    const position = this.positionOf(parent);
    return position === null ? null : position + 1 + offset;
  }

  private positionOf(node: Node | null): number | null {
    let found: number | null = null;
    this.tr.doc.descendants((candidate, position) => {
      if (found !== null) return false;
      if (candidate === node) found = position;
      return found === null;
    });
    return found;
  }
}

/** Tablonun sütun genişlikleri; tarayıcı da ilk satıra bakar. */
const columnWidths = (table: Node): Array<number | null> =>
  table.firstChild!.children.flatMap((cell) => {
    const span = Number(cell.attrs.colspan ?? 1);
    const widths = (cell.attrs.colwidth ?? []) as number[];
    return Array.from({ length: span }, (_, index) => widths[index] || null);
  });

/** Bölünen tablonun alt parçası da üsttekinin sütun genişlikleriyle çizilir. */
function keepColumnWidths(tr: Transaction, lowerPos: number): void {
  const { nodeBefore: upper, nodeAfter: lower } = tr.doc.resolve(lowerPos);
  if (!isTable(upper) || !isTable(lower)) return;
  const widths = columnWidths(upper!);
  if (columnWidths(lower!).length !== widths.length) return;
  let column = 0;
  lower!.firstChild!.forEach((cell, offset) => {
    const own = widths.slice(column, (column += Number(cell.attrs.colspan ?? 1)));
    const colwidth = own.some(Boolean) ? own.map((width) => width ?? 0) : null;
    if (JSON.stringify(colwidth) === JSON.stringify(cell.attrs.colwidth)) return;
    tr.setNodeMarkup(lowerPos + 2 + offset, undefined, { ...cell.attrs, colwidth });
  });
}

export interface CellCut {
  /** Bu sayfada bütün kalan blok sayısı. */
  keep: number;
  /** Ardındaki paragraf bölünüyorsa içindeki konum. */
  offset: number | null;
}

/** Satırın `cell` numaralı hücresindeki `block` numaralı bloğun yazı başı. */
function blockStart(doc: Node, rowPos: number, cell: number, block: number): number {
  const row = doc.nodeAt(rowPos)!;
  let pos = rowPos + 1;
  for (let index = 0; index < cell; index += 1) pos += row.child(index).nodeSize;
  pos += 1;
  for (let index = 0; index < block; index += 1) {
    pos += row.child(cell).child(index).nodeSize;
  }
  return pos + 1;
}

/** `lower`, `upper` bloğunun sonraki sayfadaki devamı mı? */
export function canContinue(
  upper: Node | null | undefined,
  lower: Node | null | undefined,
): boolean {
  return (
    !!upper && !!lower && lower.attrs.continuation === true && upper.type === lower.type
  );
}

export interface BodyBlock {
  node: Node;
  pos: number;
  /** Sayfa içindeki sırası. */
  index: number;
}

/** Sayfanın üst ve alt bilgi dışındaki blokları. */
export function bodyBlocks(page: Node, pagePos: number): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  page.forEach((node, offset, index) => {
    if (!isPageDecoration(node)) blocks.push({ node, pos: pagePos + 1 + offset, index });
  });
  return blocks;
}

export function pagePosition(doc: Node, index: number): number {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  return pos;
}

const lastOf = <T>(items: readonly T[]): T | undefined => items[items.length - 1];

/** Bloğun ilk paragrafı (listede ilk maddeninki). */
export function firstText(node: Node | null | undefined): Node | null {
  let current: Node | null | undefined = node;
  while (current && !current.isTextblock) current = current.firstChild;
  return current ?? null;
}

/**
 * İmlecin bulunduğu liste ya da tablo birkaç sayfaya bölünmüşse parçaları tek
 * blok yapar; sütun ekleme gibi bir komut böylece bütününe işler. Sayfalama
 * ardından yeniden böler. Bölünmemişse `null`.
 */
export function joinSplitBlock(state: EditorState): Transaction | null {
  const { doc, selection } = state;
  if (selection.$from.depth < 2) return null;
  const own = selection.$from.node(2);
  if (!isList(own) && !isTable(own)) return null;
  let first = selection.$from.index(0);
  const bodyOf = (index: number, page = doc) =>
    index >= 0 && index < page.childCount
      ? bodyBlocks(page.child(index), pagePosition(page, index))
      : [];
  const continues = (index: number, page = doc) =>
    index > 0 &&
    index < page.childCount &&
    page.child(index).attrs.manualBreak !== true &&
    canContinue(lastOf(bodyOf(index - 1, page))?.node, bodyOf(index, page)[0]?.node);
  if (own === bodyOf(first)[0]?.node) {
    while (continues(first) && bodyOf(first).length === 1) first -= 1;
    if (continues(first)) first -= 1;
  }
  if (!(own === lastOf(bodyOf(first))?.node || first < selection.$from.index(0))) return null;
  if (!continues(first + 1)) return null;

  const change = new FlowChange(state.tr);
  const { tr } = change;
  while (continues(first + 1, tr.doc)) pullBlock(change, first);
  return change.keepSelection(selection);
}

/** İki sayfa arasındaki sınır: alttaki sayfanın alt bilgisinden üst bilgisine kadar. */
function boundaryAfter(doc: Node, index: number): { from: number; to: number } {
  const page = doc.child(index);
  const next = doc.child(index + 1);
  const end = pagePosition(doc, index) + page.nodeSize;
  const footer = decorationOf(page, 'documentFooter');
  const header = decorationOf(next, 'documentHeader');
  return {
    from: end - 1 - (footer?.nodeSize ?? 0),
    to: end + 1 + (header?.nodeSize ?? 0),
  };
}

const decorationOf = (page: Node, name: string) =>
  page.children.find((node) => node.type.name === name);

/**
 * `pos` konumuna sayfa sınırı koyar. Yazı silinip yeniden eklenmez, yalnız
 * sınır yer değiştirir: böylece geri almanın adımları doğru yere eşlenir.
 */
function insertBoundary(
  tr: Transaction,
  pos: number,
  upper: { page: Node; footer?: Node },
  lower: { attrs: Node['attrs'] | null; header?: Node },
): void {
  const type = upper.page.type;
  const nodes = [
    type.create(upper.page.attrs, upper.footer),
    // Sayfanın ilk paragrafı değişti: önceki sayfada kalan boşluk yeniden ölçülür.
    type.create({ ...lower.attrs, spaceLeft: null }, lower.header),
  ];
  tr.step(new ReplaceStep(pos, pos, new Slice(Fragment.from(nodes), 1, 1)));
}

/** Sonraki sayfanın ilk bloğunu `index` sayfasının sonuna alır. */
export function pullBlock(change: FlowChange, index: number): void {
  const { tr } = change;
  const page = tr.doc.child(index);
  const next = tr.doc.child(index + 1);
  const [block, ...rest] = bodyBlocks(next, pagePosition(tr.doc, index + 1));
  const { from, to } = boundaryAfter(tr.doc, index);
  tr.delete(from, to);
  const step = tr.steps.length;
  if (!change.join(from) && block.node.attrs.continuation && !isTextBlock(block.node)) {
    tr.setNodeMarkup(from, undefined, { ...block.node.attrs, continuation: null });
  }
  if (rest.length === 0) return;
  insertBoundary(
    tr,
    tr.mapping.slice(step).map(from + block.node.nodeSize),
    { page, footer: decorationOf(page, 'documentFooter') },
    { attrs: next.attrs, header: decorationOf(next, 'documentHeader') },
  );
}

/**
 * Sayfanın `from` numaralı bloğundan sonrasını sonraki sayfanın başına taşır.
 * Sonraki sayfa yoksa ya da "Yeni sayfa" ile açılmışsa araya sayfa girer.
 */
export function pushBlocks(change: FlowChange, index: number, from: number): void {
  const { tr } = change;
  const page = tr.doc.child(index);
  const moving = bodyBlocks(page, pagePosition(tr.doc, index)).filter(
    (block) => block.index >= from,
  );
  if (moving.length === 0) return;
  const start = moving[0].pos;
  const footer = decorationOf(page, 'documentFooter');
  const next = index + 1 < tr.doc.childCount ? tr.doc.child(index + 1) : null;
  if (next && next.attrs.manualBreak !== true) {
    const boundary = boundaryAfter(tr.doc, index);
    tr.delete(boundary.from, boundary.to);
    change.join(boundary.from);
    insertBoundary(
      tr,
      start,
      { page, footer },
      { attrs: next.attrs, header: decorationOf(next, 'documentHeader') },
    );
  } else {
    insertBoundary(
      tr,
      start,
      { page, footer },
      { attrs: null, header: decorationOf(page, 'documentHeader') },
    );
  }
}

/**
 * Bölünen tablonun bir parçasında sütun genişliği değişince öbür parçalar da
 * aynı genişliği alır. `changedAt`: kullanıcının değiştirdiği yer.
 */
export function syncColumnWidths(state: EditorState, changedAt: number): Transaction | null {
  const { doc } = state;
  const $pos = doc.resolve(Math.min(changedAt, doc.content.size));
  if ($pos.depth < 2 || !isTable($pos.node(2))) return null;
  const own = $pos.node(2);
  const widths = own.firstChild!.children.map((cell) => cell.attrs.colwidth as number[] | null);
  const page = $pos.index(0);
  const tr = state.tr;
  const apply = ({ node, pos }: BodyBlock) => {
    node.descendants((cell, offset, row, column) => {
      if (cell.type.name === 'tableRow') return true;
      if (row?.type.name === 'tableRow' && row.childCount === widths.length) {
        const value = widths[column];
        if (JSON.stringify(value) !== JSON.stringify(cell.attrs.colwidth)) {
          tr.setNodeMarkup(pos + 1 + offset, undefined, { ...cell.attrs, colwidth: value });
        }
      }
      return false;
    });
  };
  const body = (index: number) => bodyBlocks(doc.child(index), pagePosition(doc, index));
  for (let index = page; index > 0; index -= 1) {
    const upper = lastOf(body(index - 1));
    const lower = body(index)[0];
    if (index === page && lower?.node !== own) break;
    if (!upper || !canContinue(upper.node, lower?.node)) break;
    apply(upper);
    if (body(index - 1).length > 1) break;
  }
  for (let index = page; index + 1 < doc.childCount; index += 1) {
    const upper = lastOf(body(index));
    const lower = body(index + 1)[0];
    if (index === page && upper?.node !== own) break;
    if (!lower || !canContinue(upper?.node, lower.node)) break;
    apply(lower);
    if (body(index + 1).length > 1) break;
  }
  return tr.docChanged ? tr : null;
}
