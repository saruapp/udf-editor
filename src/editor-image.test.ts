import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { parseUdf } from 'js-udf-tools/browser';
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
import { DocumentImage } from './editor-image';
import { pagesToExportHtml } from './editor-pages';
import { separateBareImages, templateToDocument } from './editor-templates';
import { exportUdfBytes } from './udf-export';
import { importUdfDocument } from './udf-import';

/** Resimli belge: resim paragraftaki yerini ve hizasını korur (docs/UDF_EDITOR.md §15). */
const MARGINS = { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 };
const A = `data:image/png;base64,iVBORw0KGgo${'A'.repeat(20)}`;
const B = `data:image/png;base64,iVBORw0KGgo${'B'.repeat(20)}`;
const img = (src: string): string => `<img src="${src}" width="40" height="20">`;

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

function open(html: string): Editor {
  editor = new Editor({
    extensions: [
      StarterKit.configure({ document: false, paragraph: false, trailingNode: false }),
      EditorDocument,
      Page,
      TemplateParagraph,
      TemplateTable,
      TemplateTableRow,
      TemplateTableCell,
      TemplateTableHeader,
      DocumentImage,
      DocumentHeader,
      DocumentFooter,
    ],
    content: templateToDocument(html),
  });
  return editor;
}

/** Editör HTML'inin iskeleti: `[A]`, `[B]`, sade etiketler. */
function skeleton(html: string): string {
  return html
    .replace(/<img[^>]*src="([^"]*)"[^>]*>/g, (_tag, src: string) => (src === A ? '[A]' : '[B]'))
    .replace(/<\/?(?:section|colgroup|col|tbody)\b[^>]*>/g, '')
    .replace(/<(\w+)[^>]*text-align: ?(\w+)[^>]*>/g, '<$1:$2>')
    .replace(/<(\w+) [^>]*>/g, '<$1>');
}

describe('separateBareImages', () => {
  it('art arda duran çıplak resimleri ayrı paragraflara alır', () => {
    expect(skeleton(separateBareImages(`${img(A)}${img(B)}<p>Son</p>`))).toBe(
      '<p>[A]</p><p>[B]</p><p>Son</p>',
    );
  });

  it('hücre ve üst bilgideki çıplak resmi de paragrafa alır', () => {
    const html = `<header>${img(A)}</header><table><tbody><tr><td>${img(B)}</td></tr></tbody></table>`;
    expect(skeleton(separateBareImages(html))).toBe(
      '<header><p>[A]</p></header><table><tr><td><p>[B]</p></td></tr></table>',
    );
  });

  it('paragraftaki ve yazının yanındaki resme dokunmaz', () => {
    const html = `<p>önce ${img(A)} sonra</p><div>yazı ${img(B)}</div>`;
    expect(separateBareImages(html)).toBe(html);
  });
});

describe('editörde resim', () => {
  it('yazı ve resimler aynı paragrafta, aynı sırada kalır', () => {
    const { getHTML } = open(`<p style="text-align:center">önce ${img(A)} ara ${img(B)}</p>`);
    expect(getHTML.call(editor)).toMatch(/<p[^>]*>önce <img[^>]*> ara <img[^>]*><\/p>/);
  });

  it('taranmış sayfalar ayrı paragraf olur, araya boş paragraf girmez', () => {
    const html = skeleton(open(`${img(A)}${img(B)}`).getHTML());
    expect(html).toBe('<p>[A]</p><p>[B]</p>');
  });

  it('dışa aktarıp içe alınca üst bilgi, hücre ve paragraftaki resimler yerinde kalır', async () => {
    const source =
      `<header><table><tbody><tr><td><p style="text-align:center">${img(A)}</p></td><td><p>Büro</p></td></tr></tbody></table></header>` +
      `<p style="text-align:right">imza ${img(B)}</p>` +
      `<table><tbody><tr><td><p>${img(A)} ara ${img(B)}</p></td></tr></tbody></table>` +
      `<footer><p>${img(B)}</p></footer>`;
    const exported = pagesToExportHtml(open(source).getHTML(), 'udf');
    const { html } = await importUdfDocument(await exportUdfBytes(exported, MARGINS));

    expect(html.match(/<img /g)).toHaveLength(5);
    expect(html).toMatch(/<header><table>.*text-align:center.*<img .*Büro.*<\/table><\/header>/);
    expect(html).toMatch(/<p style="text-align:right[^>]*>(?:<span[^>]*>)?imza (?:<\/span>)?<img /);
    expect(html).toMatch(/<td[^>]*><p[^>]*><img [^>]*><span[^>]*> ara <\/span><img [^>]*><\/p><\/td>/);
    expect(html).toMatch(/<footer[^>]*><p[^>]*><img [^>]*><\/p><\/footer>/);
  });
});

describe('çok sayfalı belgede üst/alt bilgi', () => {
  it('her sayfada yinelenen üst/alt bilgi UDF içine bir kez yazılır', async () => {
    const page = (body: string, manual = ''): string =>
      `<section data-page="true" class="uyap-page"${manual}><header><p>${img(A)}</p></header>${body}<footer><p>Alt</p></footer></section>`;
    const exported = pagesToExportHtml(page('<p>bir</p>') + page('<p>iki</p>', ' data-manual-break="true"'), 'udf');
    const doc = await parseUdf(await exportUdfBytes(exported, MARGINS));

    expect(doc.elements.map((element) => element.type)).toEqual([
      'header',
      'paragraph',
      'page-break',
      'paragraph',
      'footer',
    ]);
  });
});
