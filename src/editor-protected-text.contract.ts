import type { AnyExtension, Editor } from '@tiptap/core';

/**
 * SPEC §9.89 — user-owned, reversible atomic text, independent of InlineField keys.
 * Suitable selection: nonempty text wholly within one textblock; existing atoms,
 * images, tabs and multiple blocks are rejected without changing the document.
 * A successful operation is one undoable editor transaction. The protected node
 * is a leaf atom (one document position) with rich, safely serialized text; the
 * selection cannot edit characters inside it. Unlock restores the original marks.
 * Both commands return false for an unsupported selection or absent node.
 * No network, file, template data, or persistence side effect.
 */
export interface ProtectedTextApi {
  ProtectedText: AnyExtension;
  canProtectSelectedText(editor: Editor): boolean;
  canUnprotectSelectedText(editor: Editor): boolean;
  protectSelectedText(editor: Editor): boolean;
  unprotectSelectedText(editor: Editor): boolean;
  /** Unwrap only protected-text presentation; preserve text, marks, and other nodes. */
  stripProtectedText(html: string): string;
}
