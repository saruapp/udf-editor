import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {
  EditorDocument,
  Page,
  TemplateHeading,
  TemplateParagraph,
  withoutMeasureStyle,
} from './editor-nodes';
import {
  measureStyle,
  paragraphStylePatch,
  readParagraphProperties,
} from './editor-paragraph';
import { applyParagraphStyle, indentParagraph } from './editor-commands';
import { templateToDocument } from './editor-templates';

/**
 * SPEC §9.85 Gerekçe C — ölçü tek yerde.
 *
 * Belgeden gelen `style`'daki ölçüler ayrı özniteliklere ayrılır; pencere,
 * cetvel ve girinti komutları bu özniteliklerden okur/yazar. 0 ve 1,0 gerçek
 * değer olur, eski `style` bildirimi geri gelmez.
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
    ],
    content: templateToDocument(content),
  });
}

function firstParagraphAttrs(editor: Editor): Record<string, unknown> {
  let found: Record<string, unknown> = {};
  editor.state.doc.descendants((node) => {
    if (Object.keys(found).length === 0 && node.type.name === 'paragraph') {
      found = node.attrs as Record<string, unknown>;
    }
    return Object.keys(found).length === 0;
  });
  return found;
}

describe('paragraf ölçüsü tek kaynaktan okunur ve yazılır (SPEC §9.85)', () => {
  let editor: Editor | undefined;

  afterEach(() => {
    editor?.destroy();
    editor = undefined;
  });

  it('belgeden gelen ölçüler ayrı özniteliklere ayrılır, style’da kalmaz', () => {
    const html =
      '<p style="line-height:1.5;margin-top:28.35pt;margin-bottom:3pt;margin-left:35.43pt;text-indent:14.17pt">Metin</p>';
    editor = createEditor(html);
    const attrs = firstParagraphAttrs(editor);

    expect(attrs.lineHeight).toBe('1.5');
    expect(attrs.spaceBefore).toBe('28.35pt');
    expect(attrs.spaceAfter).toBe('3pt');
    expect(attrs.indentLeft).toBe('35.43pt');
    expect(attrs.indentFirst).toBe('14.17pt');
    expect(attrs.style ?? null).toBeNull();
    expect(editor.getHTML()).not.toContain('margin-left:35.43pt');
    expect(editor.getHTML()).toContain('margin-left: 35.43pt');
  });

  it('ölçüler 0 ve 1,0 yapılabilir; pencere yeniden açılınca son değeri gösterir', () => {
    editor = createEditor(
      '<p style="line-height:1.5;margin-top:28.35pt;margin-bottom:3pt;margin-left:35.43pt;text-indent:14.17pt">Metin</p>',
    );
    const before = readParagraphProperties(
      measureStyle(firstParagraphAttrs(editor)),
    );
    expect(before.lineSpacing).toBe('1.5');
    expect(before.leftIndentCm).toBeCloseTo(1.25, 2);

    applyParagraphStyle(
      editor,
      paragraphStylePatch({
        lineSpacing: '1.0',
        spaceBeforeCm: 0,
        spaceAfterCm: 0,
        leftIndentCm: 0,
        rightIndentCm: 0,
        firstLineIndentCm: 0,
        hanging: false,
        tabStopsCm: '',
      }),
    );

    const attrs = firstParagraphAttrs(editor);
    expect(attrs.lineHeight).toBeNull();
    expect(attrs.indentLeft).toBeNull();
    expect(attrs.indentFirst).toBeNull();
    expect(attrs.spaceBefore).toBeNull();
    expect(attrs.spaceAfter).toBeNull();
    // Eski style değeri geri gelmez.
    const rendered = editor.getHTML();
    expect(rendered).not.toContain('margin-left');
    expect(rendered).not.toContain('text-indent');
    expect(rendered).not.toContain('line-height');

    const reopened = readParagraphProperties(measureStyle(attrs));
    expect(reopened.lineSpacing).toBe('1.0');
    expect(reopened.leftIndentCm).toBe(0);
    expect(reopened.firstLineIndentCm).toBe(0);
    expect(reopened.spaceBeforeCm).toBe(0);
  });

  it('girintiyi artır her basışta 25 pt ekler, azalt 0’da durur', () => {
    editor = createEditor('<p>Metin</p>');
    editor.commands.setTextSelection(2);
    indentParagraph(editor, 1);
    indentParagraph(editor, 1);
    indentParagraph(editor, 1);
    expect(firstParagraphAttrs(editor).indentLeft).toBe('75pt');

    for (let i = 0; i < 4; i += 1) indentParagraph(editor, -1);
    expect(firstParagraphAttrs(editor).indentLeft ?? null).toBeNull();
  });

  it('style’dan yalnız ölçü bildirimleri çıkarılır', () => {
    expect(
      withoutMeasureStyle(
        'margin-left:35.43pt;text-align:justify;text-indent:35.43pt;line-height:1;tab-stops:144pt',
      ),
    ).toBe('text-align:justify');
    expect(withoutMeasureStyle(null)).toBeNull();
    expect(withoutMeasureStyle('')).toBeNull();
  });

  it('line-height:1 tek satır olarak 1.0 gösterilir', () => {
    expect(readParagraphProperties('line-height:1').lineSpacing).toBe('1.0');
  });
});
