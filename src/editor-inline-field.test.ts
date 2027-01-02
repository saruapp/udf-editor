// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { InlineField } from './editor-inline-field';

describe('opt-in inline fields', () => {
  it('parses and serializes a labeled field as one selectable atom', () => {
    const editor = new Editor({ extensions: [StarterKit, InlineField], content: '<p>Text <span data-template-field="key" data-field-label="Label">Label</span></p>' });
    const field = editor.state.doc.firstChild?.lastChild;
    expect(field?.isAtom).toBe(true);
    expect(field?.nodeSize).toBe(1);
    expect(field?.attrs.key).toBe('key');
    expect(editor.getHTML()).toContain('contenteditable="false"');
    expect(editor.getHTML()).toContain('data-template-field="key"');
    // A single delete removes the whole field rather than editing its label.
    editor.commands.setNodeSelection(6);
    editor.commands.deleteSelection();
    expect(editor.getHTML()).not.toContain('data-template-field');
    expect(editor.state.doc.textContent).toBe('Text ');
    editor.destroy();
  });
});
