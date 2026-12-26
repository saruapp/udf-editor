import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  parseUdf: vi.fn(),
  renderUdfHtml: vi.fn(() => '<html><body><p>Gövde</p></body></html>'),
}));

vi.mock('js-udf-tools/browser', () => ({
  parseUdf: mocks.parseUdf,
  renderUdfHtml: mocks.renderUdfHtml,
}));

import { importUdfDocument } from './udf-import';

/**
 * Çok imzalı UDF'lerde (birden fazla `SignerInfo`) özet **tüm** imzalayanları
 * taşır; ilk imzalayan alanları geriye uyumlu kalır (`signerCount` = toplam).
 */
describe('importUdfDocument — çoklu imzalayan özeti', () => {
  beforeEach(() => {
    mocks.parseUdf.mockReset();
  });

  it('tüm imzalayanları sırayla `signers` listesine koyar', async () => {
    mocks.parseUdf.mockResolvedValue({
      template: { format_id: '1.8' },
      content: '',
      properties: {
        pageFormat: {
          mediaSizeName: '1',
          leftMargin: 42.5,
          rightMargin: 42.5,
          topMargin: 42.5,
          bottomMargin: 42.5,
          paperOrientation: 'portrait',
        },
      },
      elements: [],
      styles: [],
      signature: {
        bytes: new Uint8Array([1]),
        signers: [
          {
            commonName: 'BİRİNCİ İMZALAYAN',
            signingTime: '2025-01-14T17:19:59.000Z',
            serialNumber: '01',
            qualified: true,
          },
          {
            commonName: 'İKİNCİ İMZALAYAN',
            signingTime: '2025-01-16T12:19:31.000Z',
            serialNumber: '02',
            qualified: true,
          },
          {
            commonName: 'ÜÇÜNCÜ İMZALAYAN',
            signingTime: '2025-01-16T14:49:47.000Z',
            serialNumber: '03',
            qualified: false,
          },
        ],
      },
    });

    const result = await importUdfDocument(new Uint8Array([1, 2, 3]));
    expect(result.signature).toMatchObject({
      signerName: 'BİRİNCİ İMZALAYAN',
      serialNumber: '01',
      qualified: true,
      signerCount: 3,
      signers: [
        {
          signerName: 'BİRİNCİ İMZALAYAN',
          signingTime: '2025-01-14T17:19:59.000Z',
          serialNumber: '01',
          qualified: true,
        },
        {
          signerName: 'İKİNCİ İMZALAYAN',
          signingTime: '2025-01-16T12:19:31.000Z',
          serialNumber: '02',
          qualified: true,
        },
        {
          signerName: 'ÜÇÜNCÜ İMZALAYAN',
          signingTime: '2025-01-16T14:49:47.000Z',
          serialNumber: '03',
          qualified: false,
        },
      ],
    });
  });
});
