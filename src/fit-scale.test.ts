import { describe, expect, it } from 'vitest';
import {
  A4_HEIGHT_PX,
  A4_WIDTH_PX,
  FIT_MIN_SCALE,
  computeFitScale,
} from './fit-scale';

describe('computeFitScale — responsive A4 sığdırma', () => {
  it('A4 sabitleri 96dpi ölçüsündedir', () => {
    expect(A4_WIDTH_PX).toBeCloseTo(793.7008, 3);
    expect(A4_HEIGHT_PX).toBeCloseTo(1122.5197, 3);
  });

  it.each([
    [320, 320 / A4_WIDTH_PX],
    [360, 360 / A4_WIDTH_PX],
    [390, 390 / A4_WIDTH_PX],
    [793, 793 / A4_WIDTH_PX],
  ])('%ipx genişlikte oransal ölçek döner', (width, expected) => {
    expect(computeFitScale(width)).toBeCloseTo(expected, 5);
  });

  it('A4 genişliği ve üzerinde büyütme yapmaz (scale = 1)', () => {
    expect(computeFitScale(794)).toBe(1);
    expect(computeFitScale(1000)).toBe(1);
    expect(computeFitScale(A4_WIDTH_PX)).toBe(1);
  });

  it('minimum ölçeğin altına düşmez (clamp 0.25)', () => {
    expect(computeFitScale(10)).toBe(FIT_MIN_SCALE);
    expect(computeFitScale(0.25 * A4_WIDTH_PX)).toBeCloseTo(FIT_MIN_SCALE, 5);
    expect(computeFitScale(FIT_MIN_SCALE * A4_WIDTH_PX - 1)).toBe(FIT_MIN_SCALE);
  });

  it('geçersiz veya sıfır genişlikte güvenli varsayılan 1 döner', () => {
    expect(computeFitScale(0)).toBe(1);
    expect(computeFitScale(-50)).toBe(1);
    expect(computeFitScale(Number.NaN)).toBe(1);
    expect(computeFitScale(Number.POSITIVE_INFINITY)).toBe(1);
  });
});
