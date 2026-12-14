/** Şablon gövdesini tek A4 sayfaya sarar. */
export function templateToDocument(html: string): string {
  return `<section data-page="true" class="uyap-page uyap-template">${html}</section>`;
}

/** Boş belge: tek boş A4 sayfa. */
export const EMPTY_DOCUMENT =
  '<section data-page="true" class="uyap-page"><p></p></section>';

export interface EditorTemplateHtml {
  type: string;
  html: string;
}

/** Seçili şablon tipini bulur. */
export function findTemplate<T extends { type: string }>(
  templates: readonly T[] | undefined,
  type: string,
): T | undefined {
  return templates?.find((template) => template.type === type);
}
