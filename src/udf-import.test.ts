import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportUdfBytes } from './udf-export';
import { importUdfDocument } from './udf-import';

/**
 * SPEC §10.3 — `importUdfDocument` imza özeti döndürür; imza bloğu düzenlenebilir
 * gövdeye girmez; imzasız UDF'de `signature` tanımsızdır.
 */
const signed = new Uint8Array(
  readFileSync(join(process.cwd(), 'test/fixtures/signed-sample.udf')),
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
