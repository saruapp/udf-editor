import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';
import { DecorationSync, PageNumbers, setPageNumber, toggleDecoration } from './editor-decorations';
import { DocumentFooter, DocumentHeader, EditorDocument, Page } from './editor-nodes';

/** Üst/alt bilgi bütün sayfalarda aynı kalır (docs/UDF_EDITOR.md §17). */
let editor: Editor | undefined;
afterEach(() => editor?.destroy());

function open(...pages: string[]): Editor {
  editor = new Editor({
    extensions: [
      StarterKit.configure({ document: false, trailingNode: false }),
      EditorDocument,
      Page,
      DocumentHeader,
      DocumentFooter,
      DecorationSync,
      PageNumbers,
    ],
    content: pages.map((page) => `<section data-page="true">${page}</section>`).join(''),
  });
  return editor;
}

const page = (header: string, footer = 'Alt'): string =>
  `<header><p>${header}</p></header><p>gövde</p><footer><p>${footer}</p></footer>`;

/** `text` metninin sonuna yazar (`order`: kaçıncı geçişi). */
function typeAfter(instance: Editor, text: string, addition: string, order = 0): void {
  const found: number[] = [];
  instance.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === text) found.push(pos + node.nodeSize);
  });
  instance.commands.insertContentAt(found[order], addition);
}

const texts = (instance: Editor, type: string): string[] => {
  const found: string[] = [];
  instance.state.doc.descendants((node) => {
    if (node.type.name === type) found.push(node.textContent);
  });
  return found;
};

describe('DecorationSync', () => {
  it('bir sayfada değişen üst bilgi öbür sayfalarda da değişir', () => {
    const instance = open(page('Büro'), page('Büro'), page('Büro'));
    typeAfter(instance, 'Büro', ' Adı', 1);
    expect(texts(instance, 'documentHeader')).toEqual(['Büro Adı', 'Büro Adı', 'Büro Adı']);
    expect(texts(instance, 'documentFooter')).toEqual(['Alt', 'Alt', 'Alt']);
  });

  it('alt bilgide de aynıdır, imleç yazılan yerde kalır', () => {
    const instance = open(page('Büro'), page('Büro'));
    typeAfter(instance, 'Alt', ' bilgi', 1);
    expect(texts(instance, 'documentFooter')).toEqual(['Alt bilgi', 'Alt bilgi']);
    typeAfter(instance, 'Alt bilgi', '!', 1);
    const { $from } = instance.state.selection;
    expect($from.node(1)).toBe(instance.state.doc.child(1));
    expect($from.parent.textContent).toBe('Alt bilgi!');
  });

  it('bilerek farklı yazılmış üst bilgiye dokunmaz', () => {
    const instance = open(page('Büro'), page('Farklı'), page('Büro'));
    typeAfter(instance, 'Büro', ' Adı');
    expect(texts(instance, 'documentHeader')).toEqual(['Büro Adı', 'Farklı', 'Büro Adı']);
  });

  it('geri alma bütün sayfaları tek adımda eski haline döndürür', () => {
    const instance = open(page('Büro'), page('Büro'));
    typeAfter(instance, 'Büro', ' Adı');
    instance.commands.undo();
    expect(texts(instance, 'documentHeader')).toEqual(['Büro', 'Büro']);
    instance.commands.redo();
    expect(texts(instance, 'documentHeader')).toEqual(['Büro Adı', 'Büro Adı']);
  });

  it('gövde değişince üst bilgiler yerinde kalır', () => {
    const instance = open(page('Büro'), page('Farklı'));
    typeAfter(instance, 'gövde', ' metni');
    expect(texts(instance, 'documentHeader')).toEqual(['Büro', 'Farklı']);
  });
});

/** §23: UDF'te üst/alt bilgi ve sayfa numarası belgenindir, sayfanın değil. */
describe('üst/alt bilgi ve sayfa numarası bütün sayfalarda', () => {
  const plain = '<p>gövde</p>';
  const numbers = (instance: Editor): string[] =>
    Array.from(instance.view.dom.querySelectorAll('.udf-page-number'), (el) => el.textContent ?? '');

  it('ikinci sayfada eklenen üst bilgi her sayfaya konur, imleç o sayfada kalır', () => {
    const instance = open(plain, plain, plain);
    instance.commands.setTextSelection(instance.state.doc.child(0).nodeSize + 3);
    instance.view.dispatch(toggleDecoration(instance.state, 'documentHeader'));
    expect(texts(instance, 'documentHeader')).toHaveLength(3);
    instance.commands.insertContent('Büro');
    expect(texts(instance, 'documentHeader')).toEqual(['Büro', 'Büro', 'Büro']);
    expect(instance.state.selection.$from.index(0)).toBe(1);

    instance.view.dispatch(toggleDecoration(instance.state, 'documentHeader'));
    expect(texts(instance, 'documentHeader')).toEqual([]);
    expect(instance.state.doc.childCount).toBe(3);
  });

  it('sayfa numarası eklenir, her sayfada kendi sırasıyla görünür ve kaldırılır', () => {
    const instance = open(plain, plain);
    instance.view.dispatch(
      setPageNumber(instance.state, { type: 'documentFooter', align: 'center' }),
    );
    expect(numbers(instance)).toEqual(['1/2', '2/2']);
    expect(instance.getHTML()).toContain('BSP32_2088');
    // Numara yazıya karışmaz.
    expect(instance.getText()).not.toContain('1/2');

    instance.view.dispatch(setPageNumber(instance.state, { type: 'documentHeader', align: 'right' }));
    expect(numbers(instance)).toEqual(['1/2', '2/2']);
    expect(instance.getHTML()).toContain('BSP32_2116');
    expect(instance.getHTML()).not.toContain('BSP32_2088');

    instance.view.dispatch(setPageNumber(instance.state, null));
    expect(numbers(instance)).toEqual([]);
  });

  it('dosyadan gelen numaranın bütün öznitelikleri kayda kadar korunur', () => {
    const value = JSON.stringify({
      'pageNumber-spec': 'BSP32_2116',
      'pageNumber-foreStr': 'Dosya',
      'pageNumber-pageStartNumStr': '4',
    }).replace(/"/g, '&quot;');
    const instance = open(`<header data-page-number="${value}"><p>Üst</p></header>${plain}`);
    expect(numbers(instance)).toEqual(['Dosya4/1']);
    expect(instance.getHTML()).toContain(`data-page-number="${value}"`);
  });
});
