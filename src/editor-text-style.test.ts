import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {
  Color,
  FontFamily,
  FontSize,
  TextStyle,
} from '@tiptap/extension-text-style';
import { parseUdf, renderUdfHtml } from 'js-udf-tools/browser';
import {
  EditorDocument,
  Page,
  TemplateHeading,
  TemplateParagraph,
} from './editor-nodes';
import { templateToDocument } from './editor-templates';
import { exportUdfBytes } from './udf-export';

const MARGINS = { top: 3, right: 2, bottom: 1, left: 1.5 };

/**
 * Portal editörüyle (`UyapEditor.tsx`) aynı düğüm/eklenti yığını: sayfa
 * (`Page`), şablon paragrafı (`TemplateParagraph`) ve metin stili işaretleri.
 */
function createEditor(content: string): Editor {
  return new Editor({
    extensions: [
      StarterKit.configure({
        document: false,
        paragraph: false,
        heading: false,
        bulletList: false,
        orderedList: false,
        trailingNode: false,
      }),
      EditorDocument,
      Page,
      TemplateParagraph,
      TemplateHeading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
      TextStyle,
      FontSize,
      FontFamily,
      Color,
    ],
    content: templateToDocument(content),
  });
}

const UDF_RUN_HTML =
  '<p>yetkili <span style="font-family:\'Times New Roman\';font-size:10pt;color:#333333">EMRE TAŞ&#39;ın</span> güncel</p>';

/**
 * UDF görünümünden gelen run bazlı `font-size`/`color` stili editörde
 * korunur: TipTap bunu `textStyle` işareti olarak ayrıştırır, geri yazar ve
 * UDF dışa aktarımında `size`/`foreground` olarak dosyaya döner
 * (ör. `EMRE TAŞ'ın`: size=10, foreground=-13421773 → #333333).
 */
describe('editör metin stili — run bazlı font-size ve renk', () => {
  let editor: Editor | undefined;

  afterEach(() => {
    editor?.destroy();
    editor = undefined;
  });

  it('UDF HTML’indeki 10pt/#333333 span’ini textStyle işareti olarak ayrıştırır ve geri yazar', () => {
    editor = createEditor(UDF_RUN_HTML);

    const json = editor.getJSON() as {
      content?: Array<{
        content?: Array<{
          content?: Array<{ type?: string; text?: string; marks?: unknown[] }>;
        }>;
      }>;
    };
    const run = json.content?.[0]?.content?.[0]?.content?.find(
      (node) => node.type === 'text' && node.text === "EMRE TAŞ'ın",
    );
    expect(run?.marks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'textStyle',
          attrs: expect.objectContaining({
            fontSize: '10pt',
            color: expect.stringMatching(/^(#333333|rgb\(51, 51, 51\))$/),
          }),
        }),
      ]),
    );

    expect(editor.getHTML()).toMatch(
      /<span style="(?=[^"]*font-size: 10pt)(?=[^"]*color: (?:#333333|rgb\(51, 51, 51\)))[^"]*">EMRE TAŞ'ın<\/span>/,
    );
  });

  it('editör HTML → UDF dışa aktarımı run stilini size/foreground olarak korur', async () => {
    editor = createEditor(UDF_RUN_HTML);
    const bytes = await exportUdfBytes(editor.getHTML(), MARGINS);

    const doc = await parseUdf(bytes);
    const paragraph = doc.elements.find((element) => element.type === 'paragraph');
    if (!paragraph || paragraph.type !== 'paragraph') throw new Error('paragraph yok');
    const run = paragraph.contents.find(
      (content) =>
        doc.content.slice(content.startOffset, content.startOffset + content.length) ===
        "EMRE TAŞ'ın",
    );
    expect(run).toMatchObject({ size: 10, foreground: -13421773 });

    const html = renderUdfHtml(doc, { layout: 'flow' });
    expect(html).toMatch(
      /<span style="[^"]*font-size:10pt[^"]*color:#333333[^"]*">EMRE TAŞ&#39;ın<\/span>/,
    );
  });
});
