import type { Node } from '@tiptap/pm/model';
import { Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { cellAround, TableMap } from '@tiptap/pm/tables';

/**
 * Tabloda Tab ve Shift+Tab: UYAP'taki gibi yandaki hücreye geçer ve içindekini
 * seçer. Son hücrede Tab tablonun ardına, ilk hücrede Shift+Tab önüne çıkar;
 * yeni satır açmaz. İmleç tabloda değilse `null` döner.
 */
export function moveToCell(state: EditorState, direction: -1 | 1): Transaction | null {
  const $cell = cellAround(state.selection.$from);
  if (!$cell) return null;
  const table = $cell.node(-1);
  const start = $cell.start(-1);
  // Birleşik hücre haritada birkaç yerde görünür; sıra ilk görüldüğü yerdir.
  const cells = [...new Set(TableMap.get(table).map)];
  const target = cells[cells.indexOf($cell.pos - start) + direction];
  const { tr, doc } = state;
  if (target === undefined) {
    const outside = direction === 1 ? $cell.after(-1) : $cell.before(-1);
    const next = Selection.findFrom(doc.resolve(outside), direction, true);
    return (next ? tr.setSelection(next) : tr).scrollIntoView();
  }
  const cell = doc.nodeAt(start + target)!;
  const from = Selection.findFrom(doc.resolve(start + target + 1), 1, true);
  const to = Selection.findFrom(doc.resolve(start + target + cell.nodeSize - 1), -1, true);
  if (!from || !to) return tr;
  return tr.setSelection(TextSelection.between(from.$from, to.$to)).scrollIntoView();
}

const isDecoration = (node: Node) => /^document(?:Header|Footer)$/.test(node.type.name);

/**
 * Ctrl+Home ve Ctrl+End: belgenin gövdesinin başı ve sonu. Üst/alt bilgi sayfa
 * düğümünün içinde olduğu için tarayıcı imleci oraya götürürdü. `extend` (Shift)
 * seçimi oraya kadar uzatır.
 */
export function moveToEdge(
  state: EditorState,
  side: 'start' | 'end',
  extend: boolean,
): Transaction {
  const { doc, tr, selection } = state;
  const last = side === 'end';
  const page = last ? doc.lastChild! : doc.firstChild!;
  let position = last ? doc.content.size - 1 : 1;
  if (last) {
    for (let index = page.childCount - 1; index >= 0 && isDecoration(page.child(index)); index -= 1) {
      position -= page.child(index).nodeSize;
    }
  } else {
    for (let index = 0; index < page.childCount && isDecoration(page.child(index)); index += 1) {
      position += page.child(index).nodeSize;
    }
  }
  const found = Selection.findFrom(doc.resolve(position), last ? -1 : 1);
  if (!found) return tr;
  const target =
    extend && found instanceof TextSelection
      ? TextSelection.between(selection.$anchor, found.$head)
      : found;
  return tr.setSelection(target).scrollIntoView();
}
