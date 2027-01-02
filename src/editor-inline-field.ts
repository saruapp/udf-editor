import { Node } from '@tiptap/core';

export { ProtectedText, canProtectSelectedText, canUnprotectSelectedText, protectSelectedText, unprotectSelectedText, stripProtectedText } from './editor-protected-text';

/** Optional, application-defined inline atom. The editor knows only its key and display label. */
export const InlineField = Node.create({
  name: 'inlineField',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      key: { default: '', parseHTML: (element) => element.getAttribute('data-template-field'), rendered: false },
      label: { default: '', parseHTML: (element) => element.getAttribute('data-field-label') || element.textContent, rendered: false },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-template-field]' }];
  },
  renderHTML({ node }) {
    return ['span', {
      'data-template-field': node.attrs.key,
      'data-field-label': node.attrs.label,
      contenteditable: 'false',
      class: 'udf-inline-field',
    }, node.attrs.label];
  },
  renderText({ node }) {
    return String(node.attrs.label);
  },
});
