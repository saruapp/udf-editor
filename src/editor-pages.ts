/**
 * Dışa aktarım sayfa biçimi.
 *
 * - `udf`: sayfa sarmalayıcıları `page-break` işaretlerine çevrilir.
 * - `pdf` / `docx`: her sayfa `<section>` olarak korunur ve (son hariç)
 *   `page-break-after: always` alır — Chromium ve Word aynı sınırları görür.
 */
export type ExportPageFormat = 'udf' | 'pdf' | 'docx';

const PAGE_SECTION = /<section[^>]*\bdata-page\b[^>]*>([\s\S]*?)<\/section>/g;

/**
 * Semantik biçim etiketleri → satır içi CSS.
 *
 * js-udf-tools yalnız satır içi `font-weight`/`font-style`/`text-decoration`
 * değerlerini UDF stillerine çevirir; `<strong>`, `<em>`, `<u>`, `<s>` gibi
 * etiketleri yok sayar. Dönüşüm yalnız çıktıda yapılır (editör HTML'i semantik
 * kalır; PDF görünümü değişmez).
 */
const MARK_STYLES: Record<string, string> = {
  strong: 'font-weight:bold',
  b: 'font-weight:bold',
  em: 'font-style:italic',
  i: 'font-style:italic',
  u: 'text-decoration:underline',
  s: 'text-decoration:line-through',
  strike: 'text-decoration:line-through',
  del: 'text-decoration:line-through',
};

/**
 * `data-tab-stops` → satır içi `style="tab-stops: …"` (UDF/CSS için).
 *
 * **Attribute korunur:** `tab-stops` standart dışı bir CSS özelliğidir; Chromium
 * satır içi stili ayrıştırırken onu **atar** (özellikle PDF öncesi DOM'da).
 * Tarayıcı ölçüm betiği ve PDF durakları `data-tab-stops` üzerinden okur; UDF
 * yazıcısı ise `style` metnini okur. Bu yüzden ikisi birlikte yazılır.
 */
export function applyTabStops(html: string): string {
  return html.replace(
    /<((?:p|h[1-6]))([^>]*?)\sdata-tab-stops="([^"]*)"([^>]*?)>/g,
    (_match, tag: string, before: string, value: string, after: string) => {
      const attrs = `${before}${after}`;
      const styleMatch = /\sstyle="([^"]*)"/.exec(attrs);
      if (styleMatch) {
        const merged = `${styleMatch[1]}; tab-stops: ${value}`;
        return `<${tag} data-tab-stops="${value}"${attrs.replace(styleMatch[0], ` style="${merged}"`)}>`;
      }
      return `<${tag} data-tab-stops="${value}"${attrs} style="tab-stops: ${value}">`;
    },
  );
}

export function normalizeExportMarks(html: string): string {
  return html.replace(
    /<(\/?)(strong|b|em|i|u|s|strike|del)(\s[^>]*)?>/gi,
    (_match, closing: string, tag: string) => {
      if (closing) return '</span>';
      return `<span style="${MARK_STYLES[tag.toLowerCase()]}">`;
    },
  );
}

/** Editör HTML'inden A4 sayfa içeriklerini sırayla çıkarır. */
export function extractPages(html: string): string[] {
  const pages: string[] = [];
  PAGE_SECTION.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PAGE_SECTION.exec(html)) !== null) pages.push(match[1]);
  return pages;
}

const PAGE_HEADER = /^\s*<header\b[^>]*>[\s\S]*?<\/header>/;
const PAGE_FOOTER = /<footer\b[^>]*>(?:(?!<footer\b)[\s\S])*<\/footer>\s*$/;

/**
 * Sayfadan sayfaya kopyalanan üst/alt bilgiyi teke indirir.
 *
 * Editör üst/alt bilgiyi her sayfada gösterir; UDF'te ise tek eleman bütün
 * sayfalarda yinelenir. Hepsi yazılırsa belge yeniden açıldığında aynı antet
 * sayfa sayısı kadar üst üste çıkar. Farklı olan üst/alt bilgiye dokunulmaz.
 */
function dropRepeatedDecorations(pages: readonly string[]): string[] {
  const headers = pages.map((page) => PAGE_HEADER.exec(page)?.[0].trim());
  const footers = pages.map((page) => PAGE_FOOTER.exec(page)?.[0].trim());
  return pages.map((page, index) => {
    let content = page;
    if (index > 0 && headers[index] && headers[index] === headers[index - 1]) {
      content = content.replace(PAGE_HEADER, '');
    }
    if (footers[index] && footers[index] === footers[index + 1]) {
      content = content.replace(PAGE_FOOTER, '');
    }
    return content;
  });
}

/**
 * Editörün A4 sayfalarını dışa aktarım HTML'ine çevirir.
 *
 * - **UDF:** sayfa sarmalayıcıları ayrıştırılır; aralara `page-break-before`
 *   işaretleri konur (js-udf-tools bunları `<page-break>`e çevirir).
 * - **PDF:** her sayfa `<section>` olarak korunur; Chromium her bölümü yeni
 *   sayfaya basar (kenar boşlukları `@page`ten gelir).
 *
 * Sayfa yoksa HTML olduğu gibi döner.
 */
export function pagesToExportHtml(
  html: string,
  format: ExportPageFormat = 'udf',
): string {
  const pages = extractPages(html);
  if (pages.length === 0) return html;

  if (format === 'udf') {
    return dropRepeatedDecorations(pages)
      .map((content) => normalizeExportMarks(applyTabStops(content)))
      .join(
        '<div data-page-break="true" style="page-break-before: always;"></div>',
      );
  }

  return pages
    .map(
      (content, index) =>
        `<section data-page="true" class="uyap-page"${
          index < pages.length - 1
            ? ' style="page-break-after: always; break-after: page;"'
            : ''
        }>${normalizeExportMarks(applyTabStops(content))}</section>`,
    )
    .join('');
}
