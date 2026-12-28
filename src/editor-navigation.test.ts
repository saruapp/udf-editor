// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DocumentFooter,
  DocumentHeader,
  EditorDocument,
  Page,
  TemplateParagraph,
  TemplateTable,
  TemplateTableCell,
  TemplateTableHeader,
  TemplateTableRow,
} from './editor-nodes';
import { moveToCell, moveToEdge } from './editor-navigation';

let editor: Editor | null = null;
const open = (html: string): Editor => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: [
      EditorDocument,
      Page,
      StarterKit.configure({ document: false, paragraph: false }),
      TemplateParagraph,
      TemplateTable,
      TemplateTableRow,
      TemplateTableCell,
      TemplateTableHeader,
      DocumentHeader,
      DocumentFooter,
    ],
    content: `<section data-page="true">${html}</section>`,
  });
  return editor;
};
afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = '';
});

const select = (instance: Editor, text: string) => {
  let found = 0;
  instance.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === text) found = pos;
  });
  instance.commands.setTextSelection(found);
};
const selected = (instance: Editor) => {
  const { from, to } = instance.state.selection;
  return instance.state.doc.textBetween(from, to, '|');
};
const press = (instance: Editor, direction: -1 | 1) => {
  const tr = moveToCell(instance.state, direction);
  if (tr) instance.view.dispatch(tr);
  return tr !== null;
};

const TABLE =
  '<table><tr><td><p>A</p></td><td><p>B1</p><p>B2</p></td></tr>' +
  '<tr><td colspan="2"><p>C</p></td></tr></table>';

/** §25: UYAP'ta Tab tabloda yandaki hücreye geçer. */
describe('tabloda Tab', () => {
  it('sonraki ve önceki hücrenin içini seçer, birleşik hücreyi bir kez sayar', () => {
    const instance = open(`<p>önce</p>${TABLE}<p>sonra</p>`);
    select(instance, 'A');
    press(instance, 1);
    expect(selected(instance)).toBe('B1|B2');
    press(instance, 1);
    expect(selected(instance)).toBe('C');
    press(instance, -1);
    expect(selected(instance)).toBe('B1|B2');
  });

  it('son hücreden tablonun ardına, ilk hücreden önüne çıkar; satır eklemez', () => {
    const instance = open(`<p>önce</p>${TABLE}<p>sonra</p>`);
    select(instance, 'C');
    press(instance, 1);
    expect(instance.state.selection.$from.parent.textContent).toBe('sonra');
    select(instance, 'A');
    press(instance, -1);
    expect(instance.state.selection.$from.parent.textContent).toBe('önce');
    expect(instance.getHTML().match(/<tr/g)).toHaveLength(2);
  });

  it('tablo dışında işlem yapmaz', () => {
    const instance = open('<p>yazı</p>');
    expect(press(instance, 1)).toBe(false);
  });
});

describe('Ctrl+Home ve Ctrl+End', () => {
  const doc =
    '<header><p>üst</p></header><p>baş</p><p>orta</p><p>son</p><footer><p>alt</p></footer>';

  it('gövdenin başına ve sonuna gider, seçimi kaldırır', () => {
    const instance = open(doc);
    instance.commands.selectAll();
    instance.view.dispatch(moveToEdge(instance.state, 'end', false));
    expect(instance.state.selection.empty).toBe(true);
    expect(instance.state.selection.$from.parent.textContent).toBe('son');
    expect(instance.state.selection.$from.parentOffset).toBe(3);
    instance.view.dispatch(moveToEdge(instance.state, 'start', false));
    expect(instance.state.selection.$from.parent.textContent).toBe('baş');
  });

  it('Shift ile seçimi uca kadar uzatır', () => {
    const instance = open(doc);
    select(instance, 'orta');
    instance.view.dispatch(moveToEdge(instance.state, 'end', true));
    expect(selected(instance)).toBe('orta|son');
  });
});
