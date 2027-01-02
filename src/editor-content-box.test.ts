// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import { ContentBox, type ContentBoxView } from './editor-content-box';

const SAMPLE: Record<string, ContentBoxView> = {
  people: { name: 'People', description: 'Filled later', sampleHtml: '<p>Jane</p>', actionLabel: 'Edit' },
  one: { name: 'First part', fixed: true },
  two: { name: 'Second part', fixed: true },
};
let editor: Editor;
const create = (content: string, boxes = SAMPLE, onOpen = vi.fn()) => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: [StarterKit.configure({ trailingNode: false }), ContentBox.configure({ boxes: () => boxes, onOpen })],
    content,
  });
  return onOpen;
};
const select = (pos: number) =>
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
afterEach(() => { editor.destroy(); document.body.innerHTML = ''; });

const BOX = '<div data-content-box="people"></div>';

describe('opt-in content boxes', () => {
  it('shows name, description and sample but stores only the key', () => {
    create(`<p>A</p>${BOX}<p>B</p>`);
    expect(editor.view.dom.textContent).toContain('PeopleFilled later');
    expect(editor.view.dom.textContent).toContain('Jane');
    expect(editor.getHTML()).toBe(`<p>A</p>${BOX}<p>B</p>`);
  });

  it('opens with the button, double click and Enter', () => {
    const onOpen = create(`<p>A</p>${BOX}`);
    const dom = editor.view.dom.querySelector<HTMLElement>('.udf-content-box')!;
    dom.querySelector('button')!.click();
    dom.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    select(3);
    editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onOpen.mock.calls).toEqual([['people'], ['people'], ['people']]);
    expect(editor.getHTML()).toBe(`<p>A</p>${BOX}`);
  });

  it('is deleted as a whole and comes back with undo; typing over it keeps it', () => {
    create(`<p>A</p>${BOX}`);
    select(3);
    editor.view.someProp('handleTextInput', (handler) => handler(editor.view, 3, 4, 'x', () => editor.state.tr));
    expect(editor.getHTML()).toBe(`<p>A</p>${BOX}<p>x</p>`);
    select(3);
    editor.commands.deleteSelection();
    expect(editor.getHTML()).not.toContain('data-content-box');
    editor.commands.undo();
    expect(editor.getHTML()).toContain(BOX);
  });

  it('redraws when the application changes the sample', () => {
    const boxes = { ...SAMPLE };
    create(BOX, boxes);
    boxes.people = { ...SAMPLE.people, sampleHtml: '<p>John</p>' };
    editor.storage.contentBox.refresh.forEach((draw) => draw());
    expect(editor.view.dom.textContent).toContain('John');
  });

  it('keeps fixed section headings in place while text around them changes', () => {
    const fixed = '<div data-content-box="one"></div><p>A</p><div data-content-box="two"></div><p>B</p>';
    create(fixed);
    editor.commands.setContent(fixed.replace('<p>A</p>', '<p>AA</p>'));
    expect(editor.getHTML()).toContain('<p>AA</p>');
    editor.commands.selectAll();
    editor.commands.deleteSelection();
    expect(editor.getHTML()).toContain('data-content-box="two"');
    expect(editor.view.dom.querySelectorAll('button')).toHaveLength(0);
  });
});
