import { describe, expect, it } from 'vitest';
import { SIGNED_SAMPLE_BASE64 } from '../test/fixtures/signed-sample';
import { exportUdfBytes } from './udf-export';
import { importUdfDocument, prepareTabText } from './udf-import';

/**
 * SPEC §10.3 — `importUdfDocument` imza özeti döndürür; imza bloğu düzenlenebilir
 * gövdeye girmez; imzasız UDF'de `signature` tanımsızdır.
 */
const signed = Uint8Array.from(atob(SIGNED_SAMPLE_BASE64), (char) =>
  char.charCodeAt(0),
);

describe('importUdfDocument — imza özeti (SPEC §10.3)', () => {
  it('imzalı UDF’de imzalayan özetini döndürür', async () => {
    const result = await importUdfDocument(signed);
    expect(result.signature).toEqual(
      expect.objectContaining({
        signerName: 'TEST İMZALAYAN',
        qualified: true,
        signerCount: 1,
      }),
    );
    expect(result.signature?.serialNumber).toBe(
      '1F8C8B7A436F8EC0671EFC84E4D858E3828B2BC5',
    );
    expect(result.signature?.signingTime).toMatch(/^2026-12-21T22:00:44/);
    expect(result.signature?.signers).toEqual([
      expect.objectContaining({
        signerName: 'TEST İMZALAYAN',
        qualified: true,
      }),
    ]);
  });

  it('imza bloğu düzenlenebilir gövdeye girmez', async () => {
    const result = await importUdfDocument(signed);
    expect(result.html).not.toContain('udf-signature');
    expect(result.html).toContain('TEST İMZA BELGESİ');
  });

  it('imzasız UDF’de signature tanımsızdır', async () => {
    const unsigned = await exportUdfBytes('<p>İmzasız belge</p>', {
      top: 2,
      bottom: 2,
      left: 1.5,
      right: 1.5,
    });
    const result = await importUdfDocument(unsigned);
    expect(result.signature).toBeUndefined();
    expect(result.html).toContain('İmzasız belge');
  });
});

describe('prepareTabText — ham sekme metni', () => {
  it('ham \t metnini span.udf-tab düğümüne çevirir', () => {
    const prepared = prepareTabText('<p>Ad:\tAli</p>');
    expect(prepared).toContain('<span class="udf-tab">\t</span>');
    expect(prepared).not.toMatch(/(?<!>)\t/);
  });

  it('zaten span.udf-tab içindeki sekmeyi iç içe sarmaz', () => {
    const prepared = prepareTabText(
      '<p>Ad:<span class="udf-tab">\t</span>Ali</p>',
    );
    expect(prepared).toBe('<p>Ad:<span class="udf-tab">\t</span>Ali</p>');
  });
});
