import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, type Transaction } from '@tiptap/pm/state';

/** Sayfanın üst ya da alt bilgisi ve belgedeki yeri. */
interface Decoration {
  node: ProseMirrorNode;
  pos: number;
}

type DecorationType = 'documentHeader' | 'documentFooter';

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
