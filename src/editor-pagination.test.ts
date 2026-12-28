import { describe, expect, it } from 'vitest';
import { lineFits, pageLimits, singleLineFits, snapTextSplitIndex } from './editor-pagination';

describe('snapTextSplitIndex (grapheme sınırı)', () => {
  it('düz ASCII metinde indeksi değiştirmez', () => {
    expect(snapTextSplitIndex('Merhaba', 3)).toBe(3);
    expect(snapTextSplitIndex('Merhaba', 0)).toBe(0);
    expect(snapTextSplitIndex('Merhaba', 7)).toBe(7);
  });

  it('emoji vekil çiftinin ortasından bölmez (çiftin başına döner)', () => {
    // 'a😀b': a=0, 😀=1..2 (high=1, low=2), b=3
    const text = 'a😀b';
    expect(snapTextSplitIndex(text, 2)).toBe(1);
    expect(snapTextSplitIndex(text, 3)).toBe(3);
    expect(snapTextSplitIndex(text, 1)).toBe(1);
  });

  it('birleşik işareti taban karakterinden ayırmaz', () => {
    // 'e\u0301x': e=0, birleşik işaret=1, x=2
    expect(snapTextSplitIndex('e\u0301x', 1)).toBe(0);
    expect(snapTextSplitIndex('e\u0301x', 2)).toBe(2);
  });

  it('varyasyon seçicisi ve ZWJ emoji zincirini bölmez', () => {
    expect(snapTextSplitIndex('a\u2764\uFE0Fb', 2)).toBe(1); // kalp + VS16
    // '👨\u200D👩\u200D👧x': aile zinciri 0..7, x=8
    const family = '👨\u200D👩\u200D👧x';
    expect(snapTextSplitIndex(family, 3)).toBe(0);
    expect(snapTextSplitIndex(family, 8)).toBe(8);
  });
});

// docs/UDF_EDITOR.md §23 — UYAP'ın PDF çıktısında ölçülen sınırlar (1 pt = 1 birim).
describe('sayfa sonu', () => {
  const limits = pageLimits({ top: 0, bottom: 841.89 }, { top: 70.875, bottom: 771.015 }, 1);
  const line = (top: number, below = 0) => ({ top, bottom: top + 14, below });

  it('kâğıt ve kenar boşlukları ayrı ayrı aşağı yuvarlanır', () => {
    expect(limits.rows - limits.top).toBe(701);
    expect(limits.whole - limits.top).toBe(700);
  });

  it('üst bilgi gövdeyi kısaltınca sınır da kısalır', () => {
    const short = pageLimits({ top: 0, bottom: 841.89 }, { top: 90, bottom: 771.015 }, 1);
    expect(short.rows - short.top).toBe(681);
  });

  it('çok satırlı paragrafın satırı sınıra kadar iner', () => {
    expect(lineFits(limits.rows, limits)).toBe(true);
    expect(lineFits(limits.rows + 1, limits)).toBe(false);
  });

  it('tek satırlık paragraf altındaki boşluk da sığıyorsa kalır', () => {
    expect(singleLineFits(line(limits.whole - 14), limits)).toBe(true);
    expect(singleLineFits(line(limits.whole - 13.4, 2), limits)).toBe(false);
    expect(singleLineFits(line(limits.rows - 13), limits)).toBe(false);
  });

  it('altındaki boşluk satırdan çok taşıyorsa UYAP yazıyı kenar boşluğuna indirir', () => {
    expect(singleLineFits(line(limits.rows - 5, 4), limits)).toBe(false);
    expect(singleLineFits(line(limits.rows - 5, 12), limits)).toBe(true);
  });
});
