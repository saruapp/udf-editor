import type { Editor } from '@tiptap/react';
import { getTextBetween, getTextSerializersFromSchema } from '@tiptap/core';
import { keepTabStops } from './editor-paragraph';
import { collectTextRuns, findMatches, type SearchMatch } from './editor-search';
import { transformText, type TextCaseMode } from './editor-textcase';

/** Seçili düz metin (yoksa boş). */
export function selectedText(editor: Editor): string {
  const { from, to } = editor.state.selection;
  return getTextBetween(editor.state.doc, { from, to }, {
    blockSeparator: '\n', textSerializers: getTextSerializersFromSchema(editor.state.schema),
  });
}

/** Seçimi panoya kopyalar (düz + HTML). */
export async function copySelection(
  editor: Editor,
): Promise<'ok' | 'empty' | 'denied'> {
  const text = selectedText(editor);
  if (!text) return 'empty';
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      const { dom } = editor.view.serializeForClipboard(editor.state.selection.content());
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([dom.innerHTML], { type: 'text/html' }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    return 'ok';
  } catch {
    return 'denied';
  }
}

/** Seçimi panoya kopyalar ve siler; pano başarısızsa içerik durur. */
export async function cutSelection(
  editor: Editor,
): Promise<'ok' | 'empty' | 'denied'> {
  if (editor.state.selection.empty) return 'empty';
  const result = await copySelection(editor);
  if (result !== 'ok') return result;
  editor.chain().focus().deleteSelection().run();
  return 'ok';
}

/** Panodan düz metin yapıştırır. */
export async function pasteClipboard(
  editor: Editor,
): Promise<'ok' | 'denied' | 'empty'> {
  try {
    // Preserve editor-owned atoms on HTML clipboard paste; ordinary paste stays plain text.
    if (navigator.clipboard?.read) {
      try {
        for (const item of await navigator.clipboard.read()) {
          if (!item.types.includes('text/html')) continue;
          const html = await (await item.getType('text/html')).text();
          if (html.includes('data-protected-text') || html.includes('data-template-field')) {
            editor.chain().focus().insertContent(html).run();
            return 'ok';
          }
        }
      } catch { /* Plain text clipboard may still be available. */ }
    }
    const text = await navigator.clipboard.readText();
    if (!text) return 'empty';
    editor.chain().focus().insertContent(text).run();
    return 'ok';
  } catch {
    return 'denied';
  }
}

export interface CapturedFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  subscript: boolean;
  superscript: boolean;
  fontFamily?: string;
  fontSize?: string;
  color?: string;
  highlight?: string | null;
}

/** İmleçteki/seçimdeki karakter biçimlerini yakalar. */
export function captureFormat(editor: Editor): CapturedFormat {
  const attrs = editor.getAttributes('textStyle');
  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    subscript: editor.isActive('subscript'),
    superscript: editor.isActive('superscript'),
    fontFamily: attrs.fontFamily as string | undefined,
    fontSize: attrs.fontSize as string | undefined,
    color: attrs.color as string | undefined,
    highlight: editor.isActive('highlight')
      ? ((editor.getAttributes('highlight').color as string) ?? '#FFFF00')
      : null,
  };
}

/** Yakalanan biçimi seçime uygular. */
export function applyFormat(editor: Editor, format: CapturedFormat): void {
  const chain = editor.chain().focus();
  format.bold ? chain.setBold() : chain.unsetBold();
  format.italic ? chain.setItalic() : chain.unsetItalic();
  format.underline ? chain.setUnderline() : chain.unsetUnderline();
  format.strike ? chain.setStrike() : chain.unsetStrike();
  format.subscript ? chain.setSubscript() : chain.unsetSubscript();
  format.superscript ? chain.setSuperscript() : chain.unsetSuperscript();
  if (format.fontFamily) chain.setFontFamily(format.fontFamily);
  else chain.unsetFontFamily();
  if (format.fontSize) chain.setFontSize(format.fontSize);
  else chain.unsetFontSize();
  if (format.color) chain.setColor(format.color);
  else chain.unsetColor();
  if (format.highlight) chain.setHighlight({ color: format.highlight });
  else chain.unsetHighlight();
  chain.run();
}

/** Seçili metnin harf durumunu değiştirir (biçimler korunur). */
export function applyTextCase(editor: Editor, mode: TextCaseMode): void {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;
  if (empty) return;
  const tr = state.tr;
  const replacements: Array<{
    from: number;
    to: number;
    text: string;
    marks: never;
  }> = [];
  state.doc.nodesBetween(from, to, (node, position) => {
    if (!node.isText || !node.text) return;
    const start = Math.max(from, position);
    const end = Math.min(to, position + node.nodeSize);
    if (start >= end) return;
    const slice = node.text.slice(start - position, end - position);
    const next = transformText(slice, mode);
    if (next !== slice) {
      replacements.push({
        from: start,
        to: end,
        text: next,
        marks: node.marks as never,
      });
    }
  });
  for (const item of [...replacements].reverse()) {
    tr.replaceWith(item.from, item.to, state.schema.text(item.text, item.marks));
  }
  view.dispatch(tr);
  editor.chain().focus().run();
}

const STYLE_TO_ATTRIBUTE: Record<string, string> = {
  'line-height': 'lineHeight',
  'margin-top': 'spaceBefore',
  'margin-bottom': 'spaceAfter',
  'margin-left': 'indentLeft',
  'margin-right': 'indentRight',
  'text-indent': 'indentFirst',
  'tab-stops': 'tabStops',
};

/** Paragraf/başlık düğümlerine ölçü özniteliklerini uygular. */
export function applyParagraphStyle(
  editor: Editor,
  patch: Record<string, string | null>,
): void {
  const { state, view } = editor;
  const { from, to, $from } = state.selection;
  const tr = state.tr;

  const mergedAttrs = (attrs: Record<string, unknown>): Record<string, unknown> => {
    const next: Record<string, unknown> = { ...attrs };
    for (const [key, value] of Object.entries(patch)) {
      const attribute = STYLE_TO_ATTRIBUTE[key];
      if (!attribute) continue;
      next[attribute] =
        attribute === 'tabStops' ? keepTabStops(attrs.tabStops as string | null, value) : value;
    }
    return next;
  };

  // Cetvel imleçle (daraltılmış seçim) de çalışır: imlecin paragrafına uygula.
  if (from === to) {
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const node = $from.node(depth);
      if (!['paragraph', 'heading'].includes(node.type.name)) continue;
      tr.setNodeMarkup($from.before(depth), undefined, mergedAttrs(node.attrs));
      break;
    }
  } else {
    const seen = new Set<number>();
    state.doc.nodesBetween(from, to, (node, position) => {
      if (!['paragraph', 'heading'].includes(node.type.name)) return;
      if (seen.has(position)) return;
      seen.add(position);
      tr.setNodeMarkup(position, undefined, mergedAttrs(node.attrs));
    });
  }

  if (tr.docChanged) view.dispatch(tr);
  editor.chain().focus().run();
}

/** Paragraf girintisini 25pt adımlarla değiştirir. */
export function indentParagraph(editor: Editor, direction: 1 | -1): void {
  const { $from } = editor.state.selection;
  let current = 0;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (['paragraph', 'heading'].includes(node.type.name)) {
      // Ölçü tek yerde: `indentLeft` özniteliği (eski kayıtlarda `style`).
      const value =
        node.attrs.indentLeft ??
        /margin-left:\s*([\d.]+)pt/.exec(String(node.attrs.style ?? ''))?.[1];
      const margin = /^([\d.]+)(?:pt)?$/.exec(String(value ?? '').trim());
      current = margin ? Number.parseFloat(margin[1]) : 0;
      break;
    }
  }
  const next = Math.max(0, current + direction * 25);
  applyParagraphStyle(editor, {
    'margin-left': next ? `${next}pt` : null,
  });
}

export function matchesFor(
  editor: Editor,
  query: string,
  options: { caseSensitive?: boolean; wholeWord?: boolean },
): SearchMatch[] {
  return findMatches(collectTextRuns(editor.state.doc), query, options);
}

/** Sonraki/önceki eşleşmeyi seçer; eşleşme yoksa null. */
export function selectMatch(
  editor: Editor,
  matches: SearchMatch[],
  direction: 1 | -1,
): SearchMatch | null {
  if (!matches.length) return null;
  const cursor = editor.state.selection.from;
  const target =
    direction > 0
      ? matches.find((match) => match.from >= cursor) ?? matches[0]
      : [...matches].reverse().find((match) => match.to <= cursor) ??
        matches[matches.length - 1];
  editor.chain().focus().setTextSelection({ from: target.from, to: target.to }).run();
  return target;
}

/** Tüm eşleşmeleri tek geri alma adımında değiştirir. */
export function replaceAllMatches(
  editor: Editor,
  matches: SearchMatch[],
  replacement: string,
): number {
  if (!matches.length) return 0;
  const { state, view } = editor;
  const tr = state.tr;
  for (const match of [...matches].reverse()) {
    tr.replaceWith(match.from, match.to, state.schema.text(replacement));
  }
  view.dispatch(tr);
  return matches.length;
}
