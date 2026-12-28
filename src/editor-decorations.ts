import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration as ViewDecoration, DecorationSet } from '@tiptap/pm/view';
import {
  createPageNumber,
  pageNumberCss,
  pageNumberView,
  parsePageNumber,
  type PageNumberAlign,
} from 'js-udf-tools/browser';

/** Sayfanın üst ya da alt bilgisi ve belgedeki yeri. */
interface Decoration {
  node: ProseMirrorNode;
  pos: number;
}

export type DecorationType = 'documentHeader' | 'documentFooter';

function pageDecorations(doc: ProseMirrorNode, type: DecorationType): Array<Decoration | null> {
  const found: Array<Decoration | null> = [];
  doc.forEach((page, offset) => {
    const node = type === 'documentHeader' ? page.firstChild : page.lastChild;
    const pos =
      type === 'documentHeader' ? offset + 1 : offset + page.nodeSize - 1 - (node?.nodeSize ?? 0);
    found.push(node?.type.name === type ? { node, pos } : null);
  });
  return found;
}

/** Eksik sayfalara üst ya da alt bilgi ekler. */
function addToAllPages(tr: Transaction, type: DecorationType, node: ProseMirrorNode): void {
  const existing = pageDecorations(tr.doc, type);
  const start = tr.mapping.maps.length;
  tr.doc.forEach((page, offset, index) => {
    if (existing[index]) return;
    const pos = type === 'documentHeader' ? offset + 1 : offset + page.nodeSize - 1;
    tr.insert(tr.mapping.slice(start).map(pos), node);
  });
}

/** Seçimi, imlecin bulunduğu sayfanın üst ya da alt bilgisine koyar. */
function selectOnPage(tr: Transaction, type: DecorationType, pageIndex: number): void {
  const target = pageDecorations(tr.doc, type)[pageIndex];
  if (target) tr.setSelection(TextSelection.near(tr.doc.resolve(target.pos + 1)));
}

/**
 * Üst ya da alt bilgiyi bütün sayfalara ekler, varsa hepsinden kaldırır.
 *
 * UDF'te bu bilgi belgenindir: hangi sayfada eklenirse eklensin her sayfada görünür.
 */
export function toggleDecoration(state: EditorState, type: DecorationType): Transaction {
  const { tr, schema, selection } = state;
  const existing = pageDecorations(state.doc, type);
  if (existing.some(Boolean)) {
    for (const item of existing) {
      if (!item) continue;
      const from = tr.mapping.map(item.pos);
      tr.delete(from, from + item.node.nodeSize);
    }
    return tr;
  }
  addToAllPages(tr, type, schema.nodes[type].create(null, schema.nodes.paragraph.create()));
  selectOnPage(tr, type, selection.$from.index(0));
  return tr;
}

/**
 * Sayfa numarasını koyar ya da (`null`) kaldırır. Belgede tek numara olur; üst ya
 * da alt bilgi yoksa eklenir.
 */
export function setPageNumber(
  state: EditorState,
  place: { type: DecorationType; align: PageNumberAlign } | null,
): Transaction {
  const { tr, schema } = state;
  for (const type of ['documentHeader', 'documentFooter'] as const) {
    if (place?.type === type) {
      addToAllPages(tr, type, schema.nodes[type].create(null, schema.nodes.paragraph.create()));
    }
    const pageNumber =
      place?.type === type
        ? JSON.stringify(createPageNumber(type === 'documentHeader' ? 'header' : 'footer', place.align))
        : null;
    for (const item of pageDecorations(tr.doc, type)) {
      if (item && item.node.attrs.pageNumber !== pageNumber) {
        tr.setNodeMarkup(item.pos, undefined, { ...item.node.attrs, pageNumber });
      }
    }
  }
  return tr;
}

/** Her sayfanın numarası; yalnız ekrandaki süslemedir, yazıya karışmaz. */
function pageNumberDecorations(doc: ProseMirrorNode): DecorationSet {
  const found: ViewDecoration[] = [];
  for (const type of ['documentHeader', 'documentFooter'] as const) {
    const kind = type === 'documentHeader' ? 'header' : 'footer';
    pageDecorations(doc, type).forEach((item, index) => {
      const attributes = parsePageNumber(item?.node.attrs.pageNumber as string | null);
      const view = pageNumberView(attributes, index + 1, doc.childCount);
      if (!item || !view) return;
      const css = pageNumberCss(kind, view);
      found.push(
        ViewDecoration.widget(
          item.pos + item.node.nodeSize - 1,
          () => {
            const element = document.createElement('div');
            element.className = 'udf-page-number';
            element.contentEditable = 'false';
            element.style.cssText = css;
            element.textContent = view.text;
            return element;
          },
          { side: 1, ignoreSelection: true, key: `${view.text}|${css}` },
        ),
      );
    });
  }
  return DecorationSet.create(doc, found);
}

const pageNumberKey = new PluginKey<DecorationSet>('pageNumbers');

/** Sayfa numarasını ekranda UYAP'taki yerinde gösterir. */
export const PageNumbers = Extension.create({
  name: 'pageNumbers',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: pageNumberKey,
        state: {
          init: (_config, state) => pageNumberDecorations(state.doc),
          apply: (tr, value) => (tr.docChanged ? pageNumberDecorations(tr.doc) : value),
        },
        props: { decorations: (state) => pageNumberKey.getState(state) },
      }),
    ];
  },
});

/** Bir sayfada değişen üst/alt bilgiyi, öncesinde onunla aynı olan sayfalara taşır. */
function syncDecoration(
  tr: Transaction,
  oldDoc: ProseMirrorNode,
  newDoc: ProseMirrorNode,
  type: DecorationType,
): void {
  const before = pageDecorations(oldDoc, type);
  const after = pageDecorations(newDoc, type);
  const index = after.findIndex((current, i) => {
    const previous = before[i];
    return current && previous && current.node !== previous.node && !current.node.eq(previous.node);
  });
  if (index < 0) return;
  const previous = before[index]!.node;
  const changed = after[index]!.node;
  for (const other of after) {
    if (!other || !other.node.eq(previous)) continue;
    const from = tr.mapping.map(other.pos);
    tr.replaceWith(from, from + other.node.nodeSize, changed);
  }
}

/**
 * Üst/alt bilgiyi sayfalarda aynı tutar (UDF_EDITOR.md §17).
 *
 * UDF'te üst bilgi tektir ve her sayfada yinelenir; editör ise her sayfaya bir
 * kopya koyar. Kopyalar ayrışırsa dosyaya birden çok üst bilgi yazılır.
 */
export const DecorationSync = Extension.create({
  name: 'decorationSync',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(transactions, oldState, newState) {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;
          // Sayfa sayısı değişmişse bu bir sayfalama adımıdır, düzenleme değil.
          if (oldState.doc.childCount !== newState.doc.childCount) return null;
          const { tr } = newState;
          syncDecoration(tr, oldState.doc, newState.doc, 'documentHeader');
          syncDecoration(tr, oldState.doc, newState.doc, 'documentFooter');
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
