/**
 * Dışa aktarım sayfa biçimi.
 *
 * - `udf`: sayfa sarmalayıcıları kalkar; yalnız "Yeni sayfa" sınırları
 *   `page-break` işareti olur.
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

/**
 * Paragrafın sonundaki Shift+Enter ekranda boş bir satır açar; HTML'de son
 * `<br>` satır açmadığı için bir tane daha yazılır.
 */
function keepTrailingBreak(html: string): string {
  return html.replace(
    /<br\s*\/?>(?=(?:<\/(?:span|strong|em|u|s|b|i|a|mark|sub|sup)>)*<\/(?:p|h[1-6])>)/g,
    '<br><br>',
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

const PAGE_BREAK =
  '<div data-page-break="true" style="page-break-before: always;"></div>';

/** Her sayfanın "Yeni sayfa" ile açılıp açılmadığı. */
function manualBreaks(html: string): boolean[] {
  return (html.match(/<section[^>]*\bdata-page\b[^>]*>/g) ?? []).map((tag) =>
    tag.includes('data-manual-break="true"'),
  );
}

/** Editörün kendi işaretleri çıktıya yazılmaz. */
function dropFlowMarks(html: string): string {
  return keepTrailingBreak(html).replace(
    /(<[^>]*?)\s+data-(?:continuation|manual-break|filler)="true"/g,
    '$1',
  );
}

/** Bölünen listenin ya da tablonun parçası; ilk sayfadaki parçaya eklenir. */
const SPLIT_BLOCK = /<(?:ul|ol|table)\b[^>]*\sdata-continuation="true"/;

const isPart = (element: Element | null | undefined): element is Element =>
  element?.getAttribute('data-continuation') === 'true';

const isFiller = (element: Element | null | undefined) =>
  element?.getAttribute('data-filler') === 'true' && !element.textContent;

/** `lower`ın içini `upper`ın sonuna taşır; aradaki bölünen parçalar da birleşir. */
function appendPart(upper: Element, lower: Element): void {
  if (upper.tagName === 'TR' && upper.children.length === lower.children.length) {
    Array.from(upper.children).forEach((cell, index) => {
      if (isFiller(cell.lastElementChild)) cell.lastElementChild!.remove();
      const rest = lower.children[index];
      if (isFiller(rest.firstElementChild)) rest.firstElementChild!.remove();
      appendPart(cell, rest);
      if (!cell.firstChild) cell.append(cell.ownerDocument.createElement('p'));
    });
    return;
  }
  if (isFiller(lower.firstElementChild)) lower.firstElementChild!.remove();
  const last = upper.lastElementChild;
  const first = lower.firstElementChild;
  if (last && isPart(first) && first.tagName === last.tagName) {
    first.remove();
    appendPart(last, first);
  }
  upper.append(...Array.from(lower.childNodes));
}

/** Bütün içeriği önceki sayfadaki tablo ya da listeye katılan sayfa. */
const EMPTIED_PAGE = /<section[^>]*\bdata-emptied="true"[^>]*>[\s\S]*?<\/section>/g;

/** Sayfalara bölünen liste ve tabloları ilk parçalarının sayfasında toplar. */
function joinSplitBlocks(html: string): string {
  if (!SPLIT_BLOCK.test(html)) return html;
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  let upper: Element | null = null;
  for (const page of Array.from(body.querySelectorAll('section[data-page]'))) {
    const blocks = bodyElements(page);
    const first = blocks[0];
    if (
      !page.hasAttribute('data-manual-break') &&
      isPart(first) &&
      /^(?:UL|OL|TABLE)$/.test(first.tagName) &&
      upper?.tagName === first.tagName
    ) {
      const inner = (element: Element) => element.querySelector('tbody') ?? element;
      appendPart(inner(upper), inner(first));
      first.remove();
      blocks.shift();
      if (blocks.length === 0) page.setAttribute('data-emptied', 'true');
    }
    upper = blocks[blocks.length - 1] ?? upper;
  }
  return body.innerHTML;
}

/** Editörün böldüğü iki sayfayı birleştirir; bölünen paragraf tek paragraf olur. */
function joinPages(before: string, page: string): string {
  const header = PAGE_HEADER.exec(page)?.[0] ?? '';
  const body = page.slice(header.length);
  const footer = PAGE_FOOTER.exec(before)?.[0] ?? '';
  const above = before.slice(0, before.length - footer.length);
  const start = /^\s*<(p|h[1-6])\b[^>]*\sdata-continuation="true"[^>]*>/.exec(
    body,
  );
  const end = start && new RegExp(`</${start[1]}>\\s*$`).exec(above);
  if (!start || !end) return before + page;
  // Bu sınırda değişen üst/alt bilgi paragrafın ortasına giremez, başa alınır.
  return `${header}${footer}${above.slice(0, end.index)}${body.slice(start[0].length)}`;
}

/**
 * Paragrafı sonraki sayfada süren sayfanın son satırı paragrafın sonu değildir:
 * iki yana yaslanır (tarayıcı sola bırakırdı) ve `data-split` ile işaretlenir.
 */
function markSplitTexts(html: string): string {
  if (!/data-(?:continuation="true"|space-left=)/.test(html)) return html;
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const visit = (upper: Element | null, lower: Element | null): void => {
    if (!upper || !isPart(lower) || upper.tagName !== lower.tagName) return;
    if (/^(?:P|H[1-6])$/.test(upper.tagName)) {
      upper.setAttribute('data-split', 'true');
      const style = upper.getAttribute('style') ?? '';
      if (/text-align:\s*justify/.test(style)) {
        upper.setAttribute(
          'style',
          style.replace(/text-align:\s*justify/, '$&; text-align-last: justify'),
        );
      }
      return;
    }
    if (upper.tagName === 'TR') {
      Array.from(upper.children).forEach((cell, index) => {
        visit(cell.lastElementChild, lower.children[index]?.firstElementChild ?? null);
      });
      return;
    }
    const inner = (element: Element) => element.querySelector('tbody') ?? element;
    const first = inner(lower).firstElementChild;
    visit(
      inner(upper).lastElementChild,
      isFiller(first) ? first!.nextElementSibling : first,
    );
  };
  let upper: Element | null = null;
  for (const page of Array.from(body.querySelectorAll('section[data-page]'))) {
    const blocks = bodyElements(page);
    visit(upper, blocks[0] ?? null);
    // Bu paragrafın üst boşluğu önceki sayfada kaldı (`Page.spaceLeft`).
    const first = page.hasAttribute('data-space-left') ? blocks[0] : null;
    const text = first?.matches('ul, ol') ? first.querySelector('p, h1, h2, h3, h4, h5, h6') : first;
    if (text) text.setAttribute('style', `${text.getAttribute('style') ?? ''}; margin-top: 0`);
    upper = blocks[blocks.length - 1] ?? null;
  }
  // Bölünen maddenin işareti yinelenmez; boş kalan hücre satırı yükseltmez.
  body.querySelectorAll<HTMLElement>('li[data-continuation]').forEach((item) => {
    if (isFiller(item.firstElementChild)) item.firstElementChild!.remove();
    item.style.listStyleType = 'none';
  });
  body.querySelectorAll<HTMLElement>('p[data-filler]').forEach((filler) => {
    if (isFiller(filler)) filler.style.margin = '0';
  });
  return body.innerHTML;
}

/** Paragrafın sonraki sayfadaki devamı ilk satır girintisini ve üst boşluğu yinelemez. */
function resetContinuedTexts(html: string): string {
  return html.replace(
    /<(?:p|h[1-6])\b[^>]*\sdata-continuation="true"[^>]*>/g,
    (tag) => {
      const reset = 'margin-top: 0; text-indent: 0;';
      return /\sstyle="/.test(tag)
        ? tag.replace(/(\sstyle="[^"]*?);?\s*"/, `$1; ${reset}"`)
        : tag.replace(/>$/, ` style="${reset}">`);
    },
  );
}

/** Sayfanın üst ve alt bilgi dışındaki blokları. */
const bodyElements = (page: Element) =>
  Array.from(page.children).filter(
    (element) => !/^(?:HEADER|FOOTER)$/.test(element.tagName),
  );

/**
 * Editörün A4 sayfalarını dışa aktarım HTML'ine çevirir.
 *
 * - **UDF:** sayfa sarmalayıcıları ayrıştırılır. Kullanıcının koyduğu sınıra
 *   `page-break-before` işareti konur (js-udf-tools bunu `<page-break>`e
 *   çevirir); editörün kendi böldüğü sınır yazılmaz, çünkü UYAP sayfayı kendisi
 *   böler. Sayfa sonunda bölünen paragraf, liste ve tablo yeniden tek olur.
 * - **PDF:** her sayfa `<section>` olarak korunur; Chromium her bölümü yeni
 *   sayfaya basar. Bölünen paragrafın son satırı yaslanır.
 * - **Word:** sayfalar korunur ama bölünen liste ve tablo tek parça yazılır.
 *
 * Sayfa yoksa HTML olduğu gibi döner.
 */
export function pagesToExportHtml(
  html: string,
  format: ExportPageFormat = 'udf',
): string {
  // Word sayfayı kendi böler; bölünmüş tablo orada iki ayrı tablo görünürdü.
  html = format === 'pdf' ? markSplitTexts(html) : joinSplitBlocks(html);
  if (format === 'docx') html = html.replace(EMPTIED_PAGE, '');
  const pages = extractPages(html);
  if (pages.length === 0) return html;

  if (format === 'udf') {
    const manual = manualBreaks(html);
    const joined = dropRepeatedDecorations(pages).reduce(
      (before, page, index) =>
        manual[index]
          ? `${before}${PAGE_BREAK}${page}`
          : joinPages(before, page),
    );
    return normalizeExportMarks(applyTabStops(dropFlowMarks(joined)));
  }

  return pages
    .map(
      (content, index) =>
        `<section data-page="true" class="uyap-page"${
          index < pages.length - 1
            ? ' style="page-break-after: always; break-after: page;"'
            : ''
        }>${normalizeExportMarks(applyTabStops(dropFlowMarks(resetContinuedTexts(content))))}</section>`,
    )
    .join('');
}
