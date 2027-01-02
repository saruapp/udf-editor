import { Node, type Editor, type JSONContent } from '@tiptap/core';
import { DOMParser as PmDomParser, DOMSerializer, Fragment, type Node as PmNode, type Schema } from '@tiptap/pm/model';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';

const NODE_NAME = 'protectedText';
const SELECTOR = 'span[data-protected-text]';

/** Only schema-validated text/marks are retained; no arbitrary HTML in attributes. */
function textNodes(schema: Schema, runs: readonly JSONContent[]): PmNode[] {
  return runs.flatMap((run) => {
    if (run.type !== 'text' || !run.text) return [];
    try {
      return [schema.nodeFromJSON(run)];
    } catch {
      return [];
    }
  });
}

function readRuns(element: HTMLElement, schema: Schema): JSONContent[] {
  const clone = element.cloneNode(true) as HTMLElement;
  // Don't recursively interpret nested atoms supplied by copied/external HTML.
  clone.querySelectorAll(SELECTOR).forEach((nested) => nested.replaceWith(...nested.childNodes));
  const slice = PmDomParser.fromSchema(schema).parseSlice(clone, { preserveWhitespace: 'full' });
  const runs: JSONContent[] = [];
  slice.content.descendants((node) => {
    if (node.isText) runs.push(node.toJSON());
    return !node.isAtom;
  });
  return runs;
}

/** A genuine leaf atom. Rich text runs are data, not editable descendants. */
export const ProtectedText = Node.create({
  name: NODE_NAME,
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { runs: { default: [], rendered: false } };
  },
  parseHTML() {
    return [{
      tag: SELECTOR,
      getAttrs: (element) => {
        const schema = this.editor?.schema;
        if (!schema) return false;
        const runs = readRuns(element as HTMLElement, schema);
        return runs.length ? { runs } : false;
      },
    }];
  },
  renderHTML({ node }) {
    const span = document.createElement('span');
    span.setAttribute('data-protected-text', 'true');
    span.setAttribute('contenteditable', 'false');
    span.className = 'udf-protected-text';
    const nodes = textNodes(node.type.schema, node.attrs.runs ?? []);
    span.append(DOMSerializer.fromSchema(node.type.schema).serializeFragment(Fragment.fromArray(nodes)));
    return span;
  },
  renderText({ node }) {
    return (node.attrs.runs as JSONContent[]).map((run) => run.text ?? '').join('');
  },
});

function selectedRuns(editor: Editor): PmNode[] | null {
  const { selection, schema } = editor.state;
  if (!schema.nodes[NODE_NAME] || !(selection instanceof TextSelection) || selection.empty ||
      !selection.$from.sameParent(selection.$to) || !selection.$from.parent.isTextblock) return null;
  const runs: PmNode[] = [];
  const content = selection.$from.parent.content.cut(selection.$from.parentOffset, selection.$to.parentOffset);
  content.forEach((node) => runs.push(node));
  return runs.length && runs.every((node) => node.isText) ? runs : null;
}

export function canProtectSelectedText(editor: Editor): boolean {
  return selectedRuns(editor) !== null;
}

export function canUnprotectSelectedText(editor: Editor): boolean {
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.node.type.name === NODE_NAME;
}

export function protectSelectedText(editor: Editor): boolean {
  const runs = selectedRuns(editor);
  if (!runs) return false;
  const { state, view } = editor;
  const { from, to } = state.selection;
  const atom = state.schema.nodes[NODE_NAME].create({ runs: runs.map((node) => node.toJSON()) });
  const tr = closeHistory(state.tr.replaceWith(from, to, atom));
  view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, from)).scrollIntoView());
  view.focus();
  return true;
}

export function unprotectSelectedText(editor: Editor): boolean {
  const { state, view } = editor;
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== NODE_NAME) return false;
  const { node, from, to } = selection;
  const runs = textNodes(state.schema, node.attrs.runs ?? []).map((text) =>
    text.mark(node.marks.reduce((marks, mark) => mark.addToSet(marks), text.marks)),
  );
  if (!runs.length) return false;
  const fragment = Fragment.fromArray(runs);
  const tr = closeHistory(state.tr.replaceWith(from, to, fragment));
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from, from + fragment.size)).scrollIntoView());
  view.focus();
  return true;
}

/** Final document exports never carry this editing-only wrapper. */
export function stripProtectedText(html: string): string {
  if (!html.includes('data-protected-text')) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll(SELECTOR).forEach((span) => span.replaceWith(...span.childNodes));
  return template.innerHTML;
}
