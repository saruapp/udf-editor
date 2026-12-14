import { describe, expect, it } from 'vitest';
import { bodyOfDocument, marginsFromDocumentHtml } from './document-udf-html';

describe('bodyOfDocument', () => {
  it('tam dokümandan body içeriğini çıkarır', () => {
    expect(
      bodyOfDocument(
        '<html><head><style>x</style></head><body class="a"><p>Gövde</p></body></html>',
      ),
    ).toBe('<p>Gövde</p>');
  });

  it('body yoksa HTML olduğu gibi döner', () => {
    expect(bodyOfDocument('<p>x</p>')).toBe('<p>x</p>');
  });
});

describe('marginsFromDocumentHtml', () => {
  const page = (margin: string) =>
    `<html><head><style>@page{size:A4;margin:${margin};}</style></head><body></body></html>`;

  it('4 değerli pt marjı cm’e çevirir (top right bottom left)', () => {
    expect(marginsFromDocumentHtml(page('85.05pt 42.525pt 85.05pt 42.525pt'))).toEqual({
      top: 3,
      right: 1.5,
      bottom: 3,
      left: 1.5,
    });
  });

  it('tek ve iki değerli kısayolları genişletir', () => {
    expect(marginsFromDocumentHtml(page('42.525pt'))).toEqual({
      top: 1.5,
      right: 1.5,
      bottom: 1.5,
      left: 1.5,
    });
    expect(marginsFromDocumentHtml(page('42.525pt 85.05pt'))).toEqual({
      top: 1.5,
      right: 3,
      bottom: 1.5,
      left: 3,
    });
  });

  it('@page kuralı yoksa A4 varsayılanını döner', () => {
    expect(marginsFromDocumentHtml('<html></html>')).toEqual({
      top: 1.5,
      right: 1.5,
      bottom: 1.5,
      left: 1.5,
    });
  });

  it('sayı olmayan değerde varsayılana döner', () => {
    expect(marginsFromDocumentHtml(page('auto'))).toEqual({
      top: 1.5,
      right: 1.5,
      bottom: 1.5,
      left: 1.5,
    });
  });
});
