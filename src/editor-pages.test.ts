import { describe, expect, it } from 'vitest';
import {
  applyTabStops,
  extractPages,
  normalizeExportMarks,
  pagesToExportHtml,
} from './editor-pages';

const TWO_PAGES =
  '<section data-page="true" class="uyap-page"><p>A</p></section>' +
  '<section data-page="true" class="uyap-page"><p>B</p></section>';

describe('extractPages', () => {
  it('sayfa içeriklerini sırayla çıkarır', () => {
    expect(extractPages(TWO_PAGES)).toEqual(['<p>A</p>', '<p>B</p>']);
  });

  it('sayfa yoksa boş dizi döner', () => {
    expect(extractPages('<p>tek akış</p>')).toEqual([]);
  });
});

describe('pagesToExportHtml', () => {
  // docs/UDF_EDITOR.md §21, madde 5 ve 6: yalnız kullanıcının kesmesi yazılır.
  const BREAK = '<div data-page-break="true" style="page-break-before: always;"></div>';
  const section = (content: string, manual = false) =>
    `<section data-page="true" class="uyap-page"${manual ? ' data-manual-break="true"' : ''}>${content}</section>`;

  it('UDF için editörün kendi böldüğü sayfaların arasına kesme koymaz', () => {
    expect(pagesToExportHtml(TWO_PAGES, 'udf')).toBe('<p>A</p><p>B</p>');
  });

  it('UDF için kullanıcının "Yeni sayfa" sınırına kesme koyar', () => {
    const html = section('<p>A</p>') + section('<p>B</p>', true) + section('<p>C</p>');
    expect(pagesToExportHtml(html, 'udf')).toBe(`<p>A</p>${BREAK}<p>B</p><p>C</p>`);
  });

  // §22: sayfa sonunda bölünen paragrafın ilk parçası da son satırına kadar yaslanır.
  it('PDF için sayfa sonunda bölünen paragrafın son satırını yaslar', () => {
    const html =
      section('<p style="text-align: justify;">Bir</p><footer><p>Alt</p></footer>') +
      section('<header><p>Üst</p></header><p data-continuation="true">iki</p>') +
      section('<p>üç</p>');
    const pages = pagesToExportHtml(html, 'pdf');
    expect(pages.match(/text-align-last/g)).toHaveLength(1);
    expect(pages).toContain('<p style="text-align: justify; text-align-last: justify;" data-split="true">Bir</p>');
  });

  // §22: ekranda boş satır açan son Shift+Enter dosyada ve PDF'te de açar.
  it('paragrafın sonundaki satır sonunu korur, ortadakine dokunmaz', () => {
    expect(pagesToExportHtml(section('<p>A<br>B<br></p>'), 'udf')).toBe('<p>A<br>B<br><br></p>');
  });

  it('UDF için sayfa sonunda bölünen paragrafı tek paragraf yazar', () => {
    const html =
      section('<p>Ön</p><p style="text-align:justify">Bir <strong>iki </strong></p>') +
      section('<p style="text-align:justify" data-continuation="true">üç</p><p>Son</p>');
    const exported = pagesToExportHtml(html, 'udf');

    expect(exported.match(/<p\b/g)).toHaveLength(3);
    expect(exported).toMatch(
      /<p style="text-align:justify">Bir <span style="font-weight:bold">iki <\/span>üç<\/p><p>Son<\/p>$/,
    );
    expect(exported).not.toContain('data-continuation');
  });

  it('bölünen paragraf üç sayfa sürse de tek paragraf olur', () => {
    const html =
      section('<p>a</p>') +
      section('<p data-continuation="true">b</p>') +
      section('<p data-continuation="true">c</p>');
    expect(pagesToExportHtml(html, 'udf')).toBe('<p>abc</p>');
  });

  it('her sayfada tekrarlanan üst ve alt bilgi birleştirmeyi engellemez, bir kez yazılır', () => {
    const page = (content: string) => section(`<header><p>Üst</p></header>${content}<footer><p>Alt</p></footer>`);
    const exported = pagesToExportHtml(
      page('<p>baş </p>') + page('<p data-continuation="true">son</p>'),
      'udf',
    );

    expect(exported).toContain('<p>baş son</p>');
    expect(exported.match(/<header/g)).toHaveLength(1);
    expect(exported.match(/<footer/g)).toHaveLength(1);
    expect(exported).not.toContain('page-break');
  });

  it('PDF ve DOCX sayfaları ekrandaki yerinden bölünür, iç işaretler çıktıya sızmaz', () => {
    const html = section('<p>a</p>') + section('<p data-continuation="true">b</p>', true);
    for (const format of ['pdf', 'docx'] as const) {
      const exported = pagesToExportHtml(html, format);
      expect(exported.match(/<section/g)).toHaveLength(2);
      expect(exported.match(/page-break-after/g)).toHaveLength(1);
      expect(exported).not.toMatch(/data-continuation|data-manual-break/);
    }
  });

  // §23: devam eden parça ilk satır değildir, girinti ve üst boşluk yinelenmez.
  it('PDF ve Word’de bölünen paragrafın devamı girintisiz başlar', () => {
    const html =
      section('<p style="margin-top: 6pt; text-indent: 30pt">a</p>') +
      section(
        '<p data-continuation="true" style="margin-top: 6pt; text-indent: 30pt">b</p>',
      );
    for (const format of ['pdf', 'docx'] as const) {
      const second = pagesToExportHtml(html, format).split('<section')[2];
      expect(second).toMatch(/text-indent: 30pt; margin-top: 0; text-indent: 0;"/);
    }
    expect(pagesToExportHtml(html, 'udf')).toBe(
      '<p style="margin-top: 6pt; text-indent: 30pt">ab</p>',
    );
  });

  it('üst boşluğu önceki sayfada kalan paragraf PDF’te en üstten başlar, dosyada boşluğu durur', () => {
    const html =
      section('<p>a</p>') +
      section('<p style="margin-top: 18pt">b</p>').replace('<section', '<section data-space-left="18"');
    expect(pagesToExportHtml(html, 'pdf')).toContain('margin-top: 18pt; margin-top: 0');
    expect(pagesToExportHtml(html, 'udf')).toBe('<p>a</p><p style="margin-top: 18pt">b</p>');
  });

  it('sayfalara bölünen tablo ve liste dosyada tek olur', () => {
    const row = (text: string, mark = '') => `<tr${mark}><td><p${mark}>${text}</p></td></tr>`;
    const mark = ' data-continuation="true"';
    const html =
      section(`<table><tbody>${row('a')}${row('b ')}</tbody></table>`) +
      section(
        `<table${mark}><tbody>${row('c', mark)}${row('d')}</tbody></table><ol><li><p>1</p></li></ol>`,
      ) +
      section(`<ol start="2"${mark}><li><p>2</p></li></ol><p>son</p>`);
    for (const format of ['udf', 'docx'] as const) {
      const exported = pagesToExportHtml(html, format);
      expect(exported.match(/<table/g)).toHaveLength(1);
      expect(exported.match(/<tr/g)).toHaveLength(3);
      expect(exported).toContain('b c');
      expect(exported.match(/<ol/g)).toHaveLength(1);
      expect(exported).not.toMatch(/data-continuation|data-emptied/);
    }
    // PDF ekrandaki sayfaları basar.
    expect(pagesToExportHtml(html, 'pdf').match(/<table/g)).toHaveLength(2);
  });

  it('PDF için sayfaları section olarak korur, sonuncuya kırılma eklemez', () => {
    const html = pagesToExportHtml(TWO_PAGES, 'pdf');
    expect(html).toContain(
      '<section data-page="true" class="uyap-page" style="page-break-after: always; break-after: page;">',
    );
    expect(html.endsWith('</section>')).toBe(true);
    expect(html.match(/page-break-after/g)).toHaveLength(1);
    expect(html).toContain('<p>A</p>');
    expect(html).toContain('<p>B</p>');
  });

  it('DOCX için de sayfaları section olarak korur (SPEC §9.48)', () => {
    const html = pagesToExportHtml(TWO_PAGES, 'docx');
    expect(html).toContain('page-break-after: always');
    expect(html.match(/page-break-after/g)).toHaveLength(1);
    expect(html).toContain('<p>A</p>');
    expect(html).toContain('<p>B</p>');
  });

  it('sayfa yoksa HTML olduğu gibi döner', () => {
    expect(pagesToExportHtml('<p>x</p>', 'udf')).toBe('<p>x</p>');
  });
});


describe('normalizeExportMarks', () => {
  it('strong/em/u/s etiketlerini satır içi CSS span biçimine çevirir', () => {
    expect(
      normalizeExportMarks(
        '<p><strong>Kalın</strong><em>İtalik</em><u>Alt</u><s>Üst</s></p>',
      ),
    ).toBe(
      '<p><span style="font-weight:bold">Kalın</span>' +
        '<span style="font-style:italic">İtalik</span>' +
        '<span style="text-decoration:underline">Alt</span>' +
        '<span style="text-decoration:line-through">Üst</span></p>',
    );
  });

  it('b/i/strike/del varyantlarını da çevirir', () => {
    expect(normalizeExportMarks('<b>b</b><i>i</i><strike>s</strike><del>d</del>')).toBe(
      '<span style="font-weight:bold">b</span>' +
        '<span style="font-style:italic">i</span>' +
        '<span style="text-decoration:line-through">s</span>' +
        '<span style="text-decoration:line-through">d</span>',
    );
  });

  it('UDF çıktısında biçimleri span olarak taşır', () => {
    const html =
      '<section data-page="true"><p><strong><em>Kalın İtalik</em></strong></p></section>';
    const exported = pagesToExportHtml(html, 'udf');
    expect(exported).toContain('font-weight:bold');
    expect(exported).toContain('font-style:italic');
    expect(exported).not.toContain('<strong>');
  });
});


describe('applyTabStops', () => {
  it('data-tab-stops değerini style içine taşır, özniteliği korur', () => {
    expect(
      applyTabStops('<p data-tab-stops="70.87pt 212.6pt">x</p>'),
    ).toBe(
      '<p data-tab-stops="70.87pt 212.6pt" style="tab-stops: 70.87pt 212.6pt">x</p>',
    );
  });

  it('mevcut style ile birleştirir; Chromium’un atacağı CSS için öznitelik kalır', () => {
    const result = applyTabStops(
      '<p style="text-align: center" data-tab-stops="70.87pt">x</p>',
    );
    expect(result).toContain('text-align: center; tab-stops: 70.87pt');
    expect(result).toContain('data-tab-stops="70.87pt"');
  });
});
