import { describe, expect, it } from 'vitest';
import {
  cycleCase,
  toTurkishCapitalize,
  toTurkishLower,
  toTurkishUpper,
  toggleCase,
} from './editor-textcase';

describe('Türkçe harf dönüşümleri', () => {
  it('küçük harf I/İ eşleşmesi', () => {
    expect(toTurkishLower('Iİ')).toBe('ıi');
    expect(toTurkishLower('İSTANBUL')).toBe('istanbul');
    expect(toTurkishLower('IŞIK')).toBe('ışık');
  });

  it('büyük harf i/ı eşleşmesi', () => {
    expect(toTurkishUpper('ıi')).toBe('Iİ');
    expect(toTurkishUpper('istanbul')).toBe('İSTANBUL');
  });

  it('her sözcüğün baş harfi büyük', () => {
    expect(toTurkishCapitalize('işçi işveren davası')).toBe(
      'İşçi İşveren Davası',
    );
  });

  it('büyük/küçük durumu tersine çevirir', () => {
    expect(toggleCase('İşÇi')).toBe('iŞçİ');
  });

  it('harf modu döngüsü: küçük → BÜYÜK → Baş Harf → küçük', () => {
    const lower = 'işçi';
    const upper = cycleCase(lower);
    expect(upper).toBe('İŞÇİ');
    const capitalized = cycleCase(upper);
    expect(capitalized).toBe('İşçi');
    expect(cycleCase(capitalized)).toBe(lower);
  });
});
