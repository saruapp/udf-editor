/** Şablon gövdesini tek A4 sayfaya sarar. */
export function templateToDocument(html: string): string {
  return `<section data-page="true" class="uyap-page uyap-template">${separateBareImages(html)}</section>`;
}

const IMAGE_CONTAINERS = 'section, div, article, main, header, footer, td, th, blockquote';
const INLINE_CONTENT = 'a, b, br, code, del, em, i, mark, s, span, strike, strong, sub, sup, u';

/**
 * Paragraf dışında duran (çıplak) her resmi kendi paragrafına alır.
 *
 * Editörde resim satır içidir; çıplak bırakılan ardışık resimler (ör. taranmış
 * sayfalar) tek paragrafta toplanırdı. Yazının yanındaki resme dokunulmaz.
 * DOM yoksa (sunucu) HTML olduğu gibi döner; editör yalnız tarayıcıda kurulur.
 */
export function separateBareImages(html: string): string {
  if (typeof document === 'undefined' || !/<img\b/i.test(html)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const image of Array.from(template.content.querySelectorAll('img'))) {
    const parent = image.parentNode;
    const isContainer =
      parent === template.content ||
      (parent instanceof Element && parent.matches(IMAGE_CONTAINERS));
    if (!parent || !isContainer) continue;
    const besideText = Array.from(parent.childNodes).some((node) =>
      node instanceof Element
        ? node.matches(INLINE_CONTENT)
        : node.nodeType === Node.TEXT_NODE && Boolean(node.nodeValue?.trim()),
    );
    if (besideText) continue;
    const paragraph = document.createElement('p');
    paragraph.setAttribute('style', 'margin-top:0pt;margin-bottom:0pt');
    parent.replaceChild(paragraph, image);
    paragraph.appendChild(image);
  }
  return template.innerHTML;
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
