import { describe, expect, it } from 'vitest';
import { parseUdf, renderUdfHtml, udfToHtml } from 'js-udf-tools/browser';
import {
  exportUdfBytes,
  marginsEqual,
  missingImagesNotice,
  preservedUdfBytes,
} from './udf-export';

const MARGINS = { top: 3, right: 2, bottom: 1, left: 1.5 };

const SAMPLE =
  '<section data-page="true" class="uyap-page">' +
  '<p class="title">Dilekçe Başlığı</p>' +
  '<p style="tab-stops:36pt 105pt">Ad:<span class="udf-tab">\t</span>' +
  'Ali Veli<span class="udf-tab">\t</span>2026/1015</p>' +
  '<p class="kvkk">KVKK metni ğüşıöçİ</p></section>';

/**
 * `.udf` dışa aktarma sözleşmesi (docs/UDF_EDITOR.md): editör HTML'i tarayıcıda
 * UDF ZIP'ine dönüşür; tab durakları, iş-belgesi sınıfları ve marjlar korunur,
 * betik/uzak kaynaklar temizlenir.
 */
describe('exportUdfBytes', () => {
  it('geçerli UDF ZIP üretir; tab durakları ve içerik korunur', async () => {
    const bytes = await exportUdfBytes(SAMPLE, MARGINS);
    expect(bytes[0]).toBe(0x50); // 'P'
    expect(bytes[1]).toBe(0x4b); // 'K' — ZIP imzası

    const doc = await parseUdf(bytes);
    const paragraph = doc.elements.find(
      (element) =>
        element.type === 'paragraph' &&
        'contents' in element &&
        element.contents.some((item) => item.isTab),
    );
    expect(paragraph).toBeDefined();
    if (!paragraph || !('contents' in paragraph)) return;
    expect(paragraph.tabStops).toBe('36.0:0:0,105.0:0:0');
    expect(paragraph.contents.filter((item) => item.isTab)).toHaveLength(2);

    const flow = renderUdfHtml(doc, { layout: 'flow' });
    expect(flow).toContain('Dilekçe Başlığı');
    expect(flow).toContain('KVKK metni ğüşıöçİ');
  });

  it('kenar boşluklarını UDF pageFormat’a cm→pt yazar', async () => {
    const bytes = await exportUdfBytes('<p>x</p>', MARGINS);
    const html = await udfToHtml(bytes);
    // top=3cm→85.039pt, right=2cm→56.693pt, bottom=1cm→28.346pt, left=1.5cm→42.52pt
    expect(html).toContain(
      'margin:85.03937007874015pt 56.69291338582677pt 28.346456692913385pt 42.519685039370074pt',
    );
  });

  it('betik, olay işleyici ve uzak kaynağı temizler', async () => {
    const bytes = await exportUdfBytes(
      '<p onclick="alert(1)">Merhaba</p><script>alert(2)</script>' +
        '<img src="http://evil/x.png">',
      MARGINS,
    );
    const html = await udfToHtml(bytes);
    expect(html).toContain('Merhaba');
    expect(html).not.toContain('alert(');
    expect(html).not.toContain('evil');
  });

  it('tek satır aralığı (1.0) ve 6pt paragraf boşluğu uygular (DOCUMENT_SPACING)', async () => {
    const bytes = await exportUdfBytes(
      '<p>Birinci satır</p><p>İkinci satır</p>',
      MARGINS,
    );
    const doc = await parseUdf(bytes);
    const paragraphs = doc.elements.filter(
      (element) => element.type === 'paragraph',
    );
    expect(paragraphs.length).toBeGreaterThanOrEqual(2);
    for (const paragraph of paragraphs) {
      if (paragraph.type !== 'paragraph') continue;
      // 1.0 çarpanı UDF'te LineSpacing niteliği yazmaz.
      expect(paragraph.lineSpacing).toBeUndefined();
      expect(paragraph.spaceAfter).toBe(6);
    }
  });

  it('dışa aktarılan UDF her zaman imzasızdır (SPEC §10.3)', async () => {
    const bytes = await exportUdfBytes(SAMPLE, MARGINS);
    const doc = await parseUdf(bytes);
    expect(doc.signature).toBeUndefined();
  });
});

/**
 * İmzalı belgede değişiklik yapmadan dışa aktarma orijinal baytları (imzaları)
 * korur; düzenleme/kenar boşluğu değişikliği imzayı düşürür (UYAP davranışı).
 */
describe('preservedUdfBytes', () => {
  const original = new Uint8Array([1, 2, 3]);

  it('değişiklik yok ve boşluklar aynıysa orijinal baytları döndürür', () => {
    expect(
      preservedUdfBytes({
        dirty: false,
        original,
        margins: { ...MARGINS },
        originalMargins: { ...MARGINS },
      }),
    ).toBe(original);
  });

  it('düzenlenmişse (dirty) orijinal baytları korumaz', () => {
    expect(
      preservedUdfBytes({
        dirty: true,
        original,
        margins: { ...MARGINS },
        originalMargins: { ...MARGINS },
      }),
    ).toBeNull();
  });

  it('kenar boşluğu değiştiyse orijinal baytları korumaz', () => {
    expect(
      preservedUdfBytes({
        dirty: false,
        original,
        margins: { ...MARGINS, left: 2 },
        originalMargins: { ...MARGINS },
      }),
    ).toBeNull();
  });

  it('orijinal bayt veya boşluk kaydı yoksa null döner', () => {
    expect(
      preservedUdfBytes({
        dirty: false,
        original: null,
        margins: { ...MARGINS },
        originalMargins: { ...MARGINS },
      }),
    ).toBeNull();
    expect(
      preservedUdfBytes({
        dirty: false,
        original,
        margins: { ...MARGINS },
        originalMargins: null,
      }),
    ).toBeNull();
  });

  it('marginsEqual tüm kenarları karşılaştırır', () => {
    expect(marginsEqual({ ...MARGINS }, { ...MARGINS })).toBe(true);
    expect(marginsEqual({ ...MARGINS }, { ...MARGINS, top: 1 })).toBe(false);
    expect(marginsEqual({ ...MARGINS }, { ...MARGINS, right: 1 })).toBe(false);
    expect(marginsEqual({ ...MARGINS }, { ...MARGINS, bottom: 2 })).toBe(false);
    expect(marginsEqual({ ...MARGINS }, { ...MARGINS, left: 1 })).toBe(false);
  });
});

/** docs/UDF_EDITOR.md §15 — belgeye konamayan resim sessizce kaybolmaz. */
describe('missingImagesNotice', () => {
  const ok = '<img src="data:image/png;base64,iVBORw0KGgo=">';

  it('bütün resimler gömülebiliyorsa uyarı vermez', () => {
    expect(missingImagesNotice('<p>Metin</p>')).toBe('');
    expect(missingImagesNotice(ok)).toBe('');
    expect(
      missingImagesNotice('<img src="data:image/png;base64,iVBO\nRw0KGgo=" alt="x">'),
    ).toBe('');
  });

  it('uzak ya da bozuk resmi sayısıyla bildirir', () => {
    expect(missingImagesNotice(`${ok}<img alt="a" src="https://ornek.test/a.png">`)).toBe(
      ' Bir resim belgeye eklenemedi.',
    );
    expect(missingImagesNotice('<img src="#"><img alt="kaynaksız">')).toBe(
      ' 2 resim belgeye eklenemedi.',
    );
  });
});
