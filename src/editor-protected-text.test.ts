import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import * as fields from './editor-inline-field';
import type { ProtectedTextApi } from './editor-protected-text.contract';
import { collectTextRuns, findMatches } from './editor-search';
import { selectedText } from './editor-commands';

/** §9.89 RED: keep the existing field API; new text protection is independent. */
const api = fields as typeof fields & ProtectedTextApi;
function createEditor(content: string) {
  return new Editor({
    extensions: [StarterKit, TextStyle, Color, FontFamily, FontSize, fields.InlineField, ...(api.ProtectedText ? [api.ProtectedText] : [])],
    content,
  });
}
const marked = '<p>A <strong>Ödeme</strong> yapıldı.</p>';
const lock = (editor: Editor) => {
  editor.commands.setTextSelection({ from: 3, to: editor.state.doc.firstChild!.nodeSize - 1 });
  expect(api.canProtectSelectedText?.(editor)).toBe(true);
  expect(api.protectSelectedText?.(editor)).toBe(true);
};

describe('bölünemez kullanıcı metni (§9.89)', () => {
  it('rich text becomes a leaf atom, with no data key, and unlock restores all marks (AK1–AK3)', () => {
    const editor = createEditor(marked);
    try {
      lock(editor);
      const node = editor.state.doc.firstChild!.lastChild!;
      expect(node.type.name).toBe('protectedText');
      expect(node.isAtom).toBe(true);
      expect(node.nodeSize).toBe(1);
      expect(editor.getHTML()).toContain('data-protected-text');
      expect(editor.getHTML()).toContain('contenteditable="false"');
      expect(editor.getHTML()).toContain('<strong>Ödeme</strong>');
      expect(editor.getHTML()).not.toContain('data-template-field');
      editor.commands.setNodeSelection(3);
      expect(api.unprotectSelectedText?.(editor)).toBe(true);
      expect(editor.getHTML()).toBe(marked);
    } finally { editor.destroy(); }
  });

  it('rejects empty, multiple-block, and existing automatic field selections unchanged (AK1–AK2)', () => {
    const editor = createEditor('<p>A <span data-template-field="dosyaNo" data-field-label="Dosya No">Dosya No</span></p><p>B</p>');
    try {
      const before = editor.getHTML();
      for (const range of [{ from: 1, to: 1 }, { from: 1, to: 4 }, { from: 1, to: 6 }]) {
        editor.commands.setTextSelection(range);
        expect(api.canProtectSelectedText?.(editor)).toBe(false);
        expect(api.protectSelectedText?.(editor)).toBe(false);
        expect(editor.getHTML()).toBe(before);
      }
      editor.commands.setNodeSelection(3);
      expect(api.unprotectSelectedText?.(editor)).toBe(false);
      expect(editor.getHTML()).toBe(before);
    } finally { editor.destroy(); }
  });

  it('deletion and undo operate on the full atom and HTML restore retains the lock (AK2–AK4)', () => {
    const editor = createEditor(marked);
    try {
      lock(editor);
      const lockedHtml = editor.getHTML();
      const copy = createEditor(lockedHtml);
      try {
        expect(copy.state.doc.firstChild?.lastChild?.nodeSize).toBe(1);
        expect(copy.getHTML()).toBe(lockedHtml);
        copy.commands.setNodeSelection(3);
        copy.commands.deleteSelection();
        expect(copy.getHTML()).toBe('<p>A </p>');
        copy.commands.undo();
        expect(copy.getHTML()).toBe(lockedHtml);
      } finally { copy.destroy(); }
      editor.commands.undo();
      expect(editor.getHTML()).toBe(marked);
      editor.commands.redo();
      expect(editor.getHTML()).toBe(lockedHtml);
    } finally { editor.destroy(); }
  });

  it('normal document HTML restores actual marked text and preserves unrelated markup (AK4)', () => {
    const html = '<p>A <span data-protected-text="true" contenteditable="false" class="udf-protected-text"><strong>Ödeme</strong> yapıldı.</span> <span class="udf-tab">\t</span></p>';
    expect(api.stripProtectedText?.(html)).toBe('<p>A <strong>Ödeme</strong> yapıldı. <span class="udf-tab">\t</span></p>');
  });

  it('clipboard copy contains the selected atom, formatting and plain text; replace cannot cross it (AK2–AK3)', () => {
    const editor = createEditor('<p>A <strong>Ödeme</strong> B</p>');
    try {
      editor.commands.setTextSelection({ from: 3, to: 8 });
      expect(api.protectSelectedText(editor)).toBe(true);
      expect(selectedText(editor)).toBe('Ödeme');
      const clipboard = editor.view.serializeForClipboard(editor.state.selection.content());
      expect(clipboard.dom.innerHTML).toContain('data-protected-text');
      expect(clipboard.dom.innerHTML).not.toContain('A ');
      const copy = createEditor('<p></p>');
      try {
        copy.commands.insertContent(clipboard.dom.innerHTML);
        expect(copy.state.doc.firstChild?.firstChild?.type.name).toBe('protectedText');
        expect(copy.getHTML()).toContain('<strong>Ödeme</strong>');
      } finally { copy.destroy(); }
      const runs = collectTextRuns(editor.state.doc);
      expect(findMatches(runs, 'Ödeme')).toEqual([]);
      expect(findMatches(runs, 'A  B')).toEqual([]);
      expect(findMatches(runs, 'B')).toHaveLength(1);
    } finally { editor.destroy(); }
  });

  it('mixed font, size, color and italic survive HTML reload and unlock (AK3–AK5)', () => {
    const editor = createEditor('<p>A <span style="font-family:Arial;font-size:14pt;color:#a80000"><em>Türkçe</em></span> metin</p>');
    try {
      const before = editor.getHTML();
      lock(editor);
      const reopened = createEditor(editor.getHTML());
      try {
        reopened.commands.setNodeSelection(3);
        expect(api.unprotectSelectedText(reopened)).toBe(true);
        expect(reopened.getHTML()).toBe(before);
      } finally { reopened.destroy(); }
    } finally { editor.destroy(); }
  });
});
