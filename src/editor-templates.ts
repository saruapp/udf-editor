import { takePageSetup } from 'js-udf-tools/browser';

/** Dolu sayfa kesmesi: `renderUdfHtml` ve `pagesToExportHtml` böyle yazar. */
const PAGE_BREAK = /<div\b[^>]*\bdata-page-break="true"[^>]*>\s*<\/div>/;
const HEADER = /^\s*<header\b[^>]*>[\s\S]*?<\/header>/;
const FOOTER = /<footer\b[^>]*>(?:(?!<footer\b)[\s\S])*<\/footer>\s*$/;

/**
 * Belge gövdesini A4 sayfalara sarar.
 *
 * Sayfa kesmesi olan belge kesmeden bölünür ve kesme "Yeni sayfa" sınırı olur;
 * üst ve alt bilgi her sayfaya konur. Kesmesiz gövde tek sayfadır, editör onu
 * kendisi böler. Sayfa ayarı işareti (yön, arka plan) yazı değildir, ayıklanır.
 */
export function templateToDocument(html: string): string {
  const body = normalizeEditorContent(separateBareImages(takePageSetup(html).html));
  const parts = body.split(PAGE_BREAK);
  const section = (content: string, manual = false) =>
    `<section data-page="true" class="uyap-page uyap-template"${
      manual ? ' data-manual-break="true"' : ''
    }>${content}</section>`;
  if (parts.length === 1) return section(body);

  const header = HEADER.exec(body)?.[0] ?? '';
  const footer = FOOTER.exec(body)?.[0] ?? '';
  return parts
    .map((part, index) => {
      let content = part;
      if (index === 0) content = content.slice(header.length);
      if (index === parts.length - 1) content = content.slice(0, content.length - footer.length);
      return section(`${header}${content.trim() ? content : '<p></p>'}${footer}`, index > 0);
    })
    .join('');
}

/** Boşluğu yazı sayılmayan kapsayıcılar. */
const BLOCK_CONTAINERS =
  'section, header, footer, div, article, main, table, colgroup, thead, tbody, tr, ul, ol';
const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, td, th, div, section, header, footer';
const BLOCK_CHILD = 'p, h1, h2, h3, h4, h5, h6, ul, ol, table, div, header, footer, section';

/**
 * Gövdeyi editörün okuyacağı biçime getirir.
 *
 * - Yan yana boşluklar yazıdır, kalır (belge `preserveWhitespace` ile okunur);
 *   kaynak HTML'in satır sonu ve girintisi yazı değildir, atılır.
 * - Maddenin hizası ve boşlukları `<li>`den içindeki paragrafa geçer; editör
 *   bunları paragrafta tutar.
 * - `background-color` taşıyan yazı editörün vurgusu (`<mark>`) olur.
 * - UDF okuyucusunun boş satıra koyduğu `&nbsp;` yazı sayılmaz.
 */
function normalizeEditorContent(html: string): string {
  if (typeof document === 'undefined') return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;

  for (const item of Array.from(root.querySelectorAll('li'))) {
    if (item.querySelector(':scope > p')) continue;
    const paragraph = document.createElement('p');
    for (const name of ['style', 'data-tab-stops']) {
      const value = item.getAttribute(name);
      if (value) paragraph.setAttribute(name, value);
      item.removeAttribute(name);
    }
    while (item.firstChild && !(item.firstChild as Element).matches?.('ul, ol, table')) {
      paragraph.appendChild(item.firstChild);
    }
    item.prepend(paragraph);
  }

  for (const span of Array.from(root.querySelectorAll<HTMLElement>('span'))) {
    const color = span.style.backgroundColor;
    if (!color || color === 'transparent' || color === 'inherit' || span.closest('mark')) continue;
    const mark = document.createElement('mark');
    mark.setAttribute('data-color', hexColor(color));
    mark.style.backgroundColor = color;
    span.style.removeProperty('background-color');
    span.replaceWith(mark);
    mark.appendChild(span);
  }

  for (const paragraph of Array.from(root.querySelectorAll('p'))) {
    if (paragraph.textContent === '\u00a0' && !paragraph.children.length) {
      paragraph.textContent = '';
    }
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    if (!/[\r\n]/.test(node.data)) {
      if (!/\S/.test(node.data) && isBetweenBlocks(node)) node.remove();
      continue;
    }
    if (!/\S/.test(node.data) && isBetweenBlocks(node)) {
      node.remove();
      continue;
    }
    // Satır sonundan önceki boşluk UDF yazısının kendisidir, yalnız satır sonu atılır.
    let text = isBlockEdge(node, 'nextSibling') ? node.data.replace(/[\r\n]\s*$/, '') : node.data;
    text = text.replace(/ *[\r\n]\s*/g, '\n');
    if (text.startsWith('\n') && isBlockEdge(node, 'previousSibling')) text = text.slice(1);
    node.data = text.replace(/\n/g, ' ');
  }
  return template.innerHTML;
}

/** Bloklar arasındaki boşluk mu? (kaynak HTML'in biçimi) */
function isBetweenBlocks(node: Text): boolean {
  const parent = node.parentNode;
  if (!(parent instanceof Element)) return true;
  return parent.matches(BLOCK_CONTAINERS) || parent.querySelector(BLOCK_CHILD) !== null;
}

/** Yazı, bloğunun o ucundaki ilk içerik mi? */
function isBlockEdge(node: Node, sibling: 'previousSibling' | 'nextSibling'): boolean {
  let current: Node | null = node;
  while (current && !(current instanceof Element && current.matches(TEXT_BLOCKS))) {
    const next: Node | null = current[sibling];
    if (next) return next instanceof Element && next.matches(`br, ${BLOCK_CHILD}`);
    current = current.parentNode;
  }
  return true;
}

/** `rgb(255, 255, 0)` → `#ffff00`; UDF yazıcısı ikisini de okur, renk kutusu onaltılık ister. */
function hexColor(color: string): string {
  const channels = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  if (!channels) return color;
  return `#${channels
    .slice(1)
    .map((channel) => Number(channel).toString(16).padStart(2, '0'))
    .join('')}`;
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
