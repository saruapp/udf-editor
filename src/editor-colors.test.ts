import { describe, expect, it } from 'vitest';
import {
  MAIN_COLORS,
  THEME_COLUMNS,
  paletteRows,
  toUdfArgb,
} from './editor-colors';

describe('UYAP renk paleti', () => {
  it('10 tema sütunu ve 6 ton taşır', () => {
    expect(THEME_COLUMNS).toHaveLength(10);
    expect(THEME_COLUMNS.every((column) => column.length === 6)).toBe(true);
    expect(MAIN_COLORS).toHaveLength(10);
    expect(paletteRows()).toHaveLength(6);
  });

  it('örnek UDF değerlerine dönüştürür (işaretli ARGB)', () => {
    expect(toUdfArgb('#FD0000')).toBe(-196608);
    expect(toUdfArgb('#FFFF00')).toBe(-256);
    expect(toUdfArgb('#FFFFFF')).toBe(-1);
    expect(toUdfArgb('#000000')).toBe(-16777216);
  });
});
