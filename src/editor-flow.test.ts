import { Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';
import { FlowChange, bodyBlocks, pagePosition, pullBlock, pushBlocks } from './editor-flow';
import {
  EditorDocument,
  Page,
  SplitBlocks,
  TemplateParagraph,
  TemplateTable,
  TemplateTableCell,
  TemplateTableHeader,
  TemplateTableRow,
} from './editor-nodes';
import { joinsWaiting } from './editor-undo';

/** docs/UDF_EDITOR.md §23 — sayfa sonunda bölünen paragraf, liste ve tablo. */
let editor: Editor;
const open = (html: string): Editor => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: [
      EditorDocument,
      Page,
      SplitBlocks,
      StarterKit.configure({ document: false, paragraph: false, trailingNode: false }),
      TemplateParagraph,
      TemplateTable,
      TemplateTableRow,
      TemplateTableCell,
      TemplateTableHeader,
    ],
    content: `<section data-page="true">${html}</section>`,
  });
  return editor;
};
afterEach(() => editor.destroy());

const doc = () => editor.state.doc;
const apply = (edit: (change: FlowChange) => void) => {
  const change = new FlowChange(editor.state.tr);
  edit(change);
  editor.view.dispatch(change.keepSelection(editor.state.selection));
};
/** Yazının geçtiği konum. */
const at = (text: string): number => {
  let found = -1;
  doc().descendants((node, pos) => {
    const index = node.isText ? node.text!.indexOf(text) : -1;
    if (found < 0 && index >= 0) found = pos + index;
  });
  return found;
};
const blocks = () => doc().firstChild!.children.map((node) => node.textContent);
const body = (index: number) => bodyBlocks(doc().child(index), pagePosition(doc(), index));
const texts = (node: Node) => node.children.map((child) => child.textContent);

describe('paragraf', () => {
  it('bölünür, ikinci parça devam sayılır, birleşince eski hâline döner', () => {
    open('<p style="text-indent: 30pt">Bir iki üç</p>');
    const before = doc().toJSON();
    apply((change) => change.split(at('iki')));
    expect(blocks()).toEqual(['Bir ', 'iki üç']);
    expect(doc().firstChild!.child(1).attrs.continuation).toBe(true);
    apply((change) => expect(change.join(at('iki') - 1)).toBe(true));
    expect(doc().toJSON()).toEqual(before);
  });

  it('ayrı iki paragraf birleştirilmez', () => {
    open('<p>Bir</p><p>İki</p>');
    apply((change) => expect(change.join(at('İki') - 1)).toBe(false));
    expect(blocks()).toEqual(['Bir', 'İki']);
  });

  it('imleç yazısıyla birlikte öbür parçaya geçer', () => {
    open('<p>Bir iki üç</p>');
    const { tr } = editor.state;
    editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at('üç') + 1)));
    apply((change) => change.split(at('iki')));
    expect(editor.state.selection.from).toBe(at('üç') + 1);
  });
});

describe('liste', () => {
  it('iki maddenin arasından bölünür, numara sürer', () => {
    open('<ol><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ol>');
    const before = doc().toJSON();
    apply((change) => change.split(at('b') - 2));
    const [upper, lower] = doc().firstChild!.children;
    expect([texts(upper), texts(lower)]).toEqual([['a'], ['b', 'c']]);
    expect(lower.attrs).toMatchObject({ start: 2, continuation: true });
    apply((change) => change.join(1 + upper.nodeSize));
    expect(doc().toJSON()).toEqual(before);
  });

  it('maddenin yazısının içinden bölünür', () => {
    open('<ul><li><p>Bir iki</p></li><li><p>c</p></li></ul>');
    const before = doc().toJSON();
    apply((change) => change.split(at('iki')));
    const [upper, lower] = doc().firstChild!.children;
    expect([texts(upper), texts(lower)]).toEqual([['Bir '], ['iki', 'c']]);
    expect(lower.firstChild!.attrs.continuation).toBe(true);
    apply((change) => change.join(1 + upper.nodeSize));
    expect(doc().toJSON()).toEqual(before);
  });
});

describe('tablo', () => {
  const TABLE =
    '<table><tbody><tr><td colwidth="75.67"><p>a bir</p><p>a iki</p></td><td><p>b</p></td></tr>' +
    '<tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table>';

  it('sütun eninin kesiri korunur', () => {
    open(TABLE);
    expect(doc().firstChild!.firstChild!.firstChild!.firstChild!.attrs.colwidth).toEqual([75.67]);
  });

  it('satır arasından bölününce alt parça aynı sütun enlerini taşır', () => {
    open(TABLE);
    const rows = doc().firstChild!.firstChild!;
    apply((change) => change.split(2 + rows.firstChild!.nodeSize));
    const [upper, lower] = doc().firstChild!.children;
    expect([upper.childCount, lower.childCount]).toEqual([1, 1]);
    expect(lower.firstChild!.firstChild!.attrs.colwidth).toEqual([75.67]);
  });

  it('satırın içinden bölünür ve birleşince yazı değişmez', () => {
    open(TABLE);
    const before = doc().textBetween(0, doc().content.size, '|');
    apply((change) =>
      change.splitRow(2, [
        { keep: 1, offset: 2 },
        { keep: 1, offset: null },
      ]),
    );
    const [upper, lower] = doc().firstChild!.children;
    expect(texts(upper.firstChild!)).toEqual(['a bira ', 'b']);
    expect(texts(lower.firstChild!)).toEqual(['iki', '']);
    apply((change) => {
      change.join(1 + upper.nodeSize);
      expect(change.rewritten).toBe(true);
    });
    expect(doc().firstChild!.childCount).toBe(1);
    expect(doc().textBetween(0, doc().content.size, '|')).toBe(before);
  });
});

describe('sayfa sınırı', () => {
  it('sığmayan bloklar sonraki sayfaya geçer, yer açılınca geri gelir', () => {
    open('<p>a</p><p>b</p><p>c</p>');
    apply((change) => pushBlocks(change, 0, 1));
    expect([body(0), body(1)].map((page) => page.map(({ node }) => node.textContent))).toEqual([
      ['a'],
      ['b', 'c'],
    ]);
    apply((change) => pullBlock(change, 0));
    expect(body(0).map(({ node }) => node.textContent)).toEqual(['a', 'b']);
    apply((change) => pullBlock(change, 0));
    expect(doc().childCount).toBe(1);
  });

  it('sınır yer değiştirince önceki sayfada kalan üst boşluk unutulur', () => {
    open('<p>a</p><p>b</p><p>c</p>');
    apply((change) => pushBlocks(change, 0, 2));
    const page = pagePosition(doc(), 1);
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(page, undefined, { ...doc().child(1).attrs, spaceLeft: 18 }),
    );
    apply((change) => pushBlocks(change, 0, 1));
    expect(doc().child(1).attrs.spaceLeft).toBeNull();
  });
});

describe('sayfalamayı bekleyen işlem', () => {
  it('ardından gelen yazı aynı geri alma adımına katılır, imleç hareketi katılmaz', () => {
    open('<p>a</p>');
    const waiting = editor.state.tr.insertText('x', 2);
    expect(joinsWaiting(editor.state.tr.insertText('y', 2), waiting)).toBe(true);
    expect(joinsWaiting(editor.state.tr, waiting)).toBe(false);
    expect(joinsWaiting(editor.state.tr.insertText('y', 2), null)).toBe(false);
  });
});
