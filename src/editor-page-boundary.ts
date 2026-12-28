import type { Node } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

/** Sayfa gövdesinin (üst/alt bilgi hariç) ilk ya da son bloğu. */
function bodyBlock(
  page: Node,
  pagePos: number,
  side: 'first' | 'last',
): { node: Node; pos: number; index: number } | null {
  let found: { node: Node; pos: number; index: number } | null = null;
  page.forEach((node, offset, index) => {
    if (node.type.name === 'documentHeader' || node.type.name === 'documentFooter') return;
    if (side === 'first' && found) return;
    found = { node, pos: pagePos + 1 + offset, index };
  });
  return found;
}

const isTextBlock = (node: Node) =>
  node.type.name === 'paragraph' || node.type.name === 'heading';

/** Satır içi içeriğin başındaki ya da sonundaki tek harfin (ya da resim, sekme) boyu. */
function edgeSize(block: Node, side: 'first' | 'last'): number {
  const child = side === 'first' ? block.firstChild : block.lastChild;
  if (!child) return 0;
  if (!child.isText) return child.nodeSize;
  const text = child.text ?? '';
  const Segmenter = (
    Intl as unknown as {
      Segmenter?: new (
        locale: string,
        options: { granularity: 'grapheme' },
      ) => { segment(value: string): Iterable<{ segment: string }> };
    }
  ).Segmenter;
  const letters = Segmenter
    ? Array.from(new Segmenter('tr', { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    : Array.from(text);
  return (side === 'first' ? letters[0] : letters[letters.length - 1]).length;
}

/**
 * Sayfa sınırındaki Backspace (`-1`) ve Delete (`1`); docs/UDF_EDITOR.md §21,
 * madde 13. İmleç sınırda değilse `null` döner ve tuş olağan yolundan işler.
 *
 * Sayfa düğümü kapalı kutudur (`isolating`), bu yüzden ProseMirror sınırı kendisi
 * geçmez. "Yeni sayfa" sınırında yalnız kesme kalkar; bölünen paragrafta komşu
 * sayfadan tek harf silinir; ayrı paragraflar birleşir. Sayfaların yeniden
 * dolması sayfalamaya kalır.
 */
export function deleteAcrossPages(state: EditorState, direction: -1 | 1): Transaction | null {
  const { selection, doc } = state;
  if (!(selection instanceof TextSelection) || !selection.$cursor) return null;
  const $cursor = selection.$cursor;
  if ($cursor.depth !== 2 || !isTextBlock($cursor.parent)) return null;
  const atEdge =
    direction === -1
      ? $cursor.parentOffset === 0
      : $cursor.parentOffset === $cursor.parent.content.size;
  if (!atEdge) return null;

  const pageIndex = $cursor.index(0);
  const pagePos = $cursor.before(1);
  const page = $cursor.node(1);
  const own = bodyBlock(page, pagePos, direction === -1 ? 'first' : 'last');
  if (!own || own.pos !== $cursor.before(2)) return null;
  const otherIndex = pageIndex + direction;
  if (otherIndex < 0 || otherIndex >= doc.childCount) return null;
  const otherPage = doc.child(otherIndex);
  const otherPos = direction === -1 ? pagePos - otherPage.nodeSize : pagePos + page.nodeSize;

  const lowerPage = direction === -1 ? page : otherPage;
  const lowerPos = direction === -1 ? pagePos : otherPos;
  const tr = state.tr;
  if (lowerPage.attrs.manualBreak === true) {
    return tr.setNodeMarkup(lowerPos, undefined, { ...lowerPage.attrs, manualBreak: null });
  }

  const other = bodyBlock(otherPage, otherPos, direction === -1 ? 'last' : 'first');
  if (!other) return null;
  const upper = direction === -1 ? other : own;
  const lower = direction === -1 ? own : other;

  // Tablo ya da liste sınırında yazı birleşmez, imleç komşu bloğa geçer.
  if (!isTextBlock(other.node)) {
    const edge = direction === -1 ? other.pos + other.node.nodeSize - 1 : other.pos + 1;
    return tr.setSelection(TextSelection.near(doc.resolve(edge), direction === -1 ? -1 : 1));
  }

  if (lower.node.attrs.continuation === true && other.node.content.size > 0) {
    const size = edgeSize(other.node, direction === -1 ? 'last' : 'first');
    const from =
      direction === -1 ? other.pos + other.node.nodeSize - 1 - size : other.pos + 1;
    tr.delete(from, from + size);
    if (direction === -1) tr.setSelection(TextSelection.create(tr.doc, from));
    return tr;
  }

  // Alttaki bloğu üsttekinin sonuna taşı. Sayfada başka gövde kalmıyorsa sayfa da gider.
  const lowerBody = lowerPage.childCount - decorationCount(lowerPage);
  if (lowerBody <= 1) tr.delete(lowerPos, lowerPos + lowerPage.nodeSize);
  else tr.delete(lower.pos, lower.pos + lower.node.nodeSize);
  // Boş paragrafa birleşen paragraf kendi hizasını ve girintisini korur.
  if (upper.node.content.size === 0) {
    tr.setNodeMarkup(upper.pos, lower.node.type, {
      ...lower.node.attrs,
      continuation: upper.node.attrs.continuation ?? null,
    });
  }
  const joinAt = upper.pos + upper.node.nodeSize - 1;
  tr.insert(joinAt, lower.node.content);
  return tr.setSelection(TextSelection.create(tr.doc, joinAt));
}

function decorationCount(page: Node): number {
  let count = 0;
  page.forEach((node) => {
    if (node.type.name === 'documentHeader' || node.type.name === 'documentFooter') count += 1;
  });
  return count;
}
