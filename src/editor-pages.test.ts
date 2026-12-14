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
  it('UDF için sayfalar arasına page-break koyar', () => {
    expect(pagesToExportHtml(TWO_PAGES, 'udf')).toBe(
      '<p>A</p>' +
        '<div data-page-break="true" style="page-break-before: always;"></div>' +
        '<p>B</p>',
    );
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
