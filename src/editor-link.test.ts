import { describe, expect, it } from 'vitest';
import { normalizeLinkHref } from './editor-link';

describe('normalizeLinkHref — bağlantı adresi', () => {
  it('http(s) ve mailto adreslerini korur', () => {
    expect(normalizeLinkHref('https://saruapp.tech/mediation')).toBe(
      'https://saruapp.tech/mediation',
    );
    expect(normalizeLinkHref('  http://example.com  ')).toBe(
      'http://example.com',
    );
    expect(normalizeLinkHref('mailto:destek@saruapp.tech')).toBe(
      'mailto:destek@saruapp.tech',
    );
  });

  it('e-posta ve şemasız alan adını tamamlar', () => {
    expect(normalizeLinkHref('destek@saruapp.tech')).toBe(
      'mailto:destek@saruapp.tech',
    );
    expect(normalizeLinkHref('saruapp.tech/mediation')).toBe(
      'https://saruapp.tech/mediation',
    );
  });

  it('tehlikeli ve bilinmeyen şemaları reddeder', () => {
    for (const raw of [
      '',
      '   ',
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,evil',
      'vbscript:msgbox(1)',
      'ftp://example.com/x',
      'tel:+905551112233',
    ]) {
      expect(normalizeLinkHref(raw)).toBeNull();
    }
  });
});
