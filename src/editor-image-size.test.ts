import { describe, expect, it } from 'vitest';
import { cmToPx, fitImageSize, formatCm, parseCm } from './editor-image-size';

/** Resim boyutu hesabı (docs/UDF_EDITOR.md §16). */
const LIMITS = { maxWidth: 600, maxHeight: 900 };

describe('fitImageSize', () => {
  it('sınırın içindeki boyutu orana göre verir', () => {
    expect(fitImageSize(300, 4 / 3, LIMITS)).toEqual({ width: 300, height: 225 });
  });

  it('genişlik sınırında iki yönde birden durur', () => {
    expect(fitImageSize(1000, 4 / 3, LIMITS)).toEqual({ width: 600, height: 450 });
  });

  it('yükseklik sınırında iki yönde birden durur', () => {
    expect(fitImageSize(500, 0.4, LIMITS)).toEqual({ width: 360, height: 900 });
  });

  it('kısa kenar 20 pikselin altına inmez', () => {
    expect(fitImageSize(1, 2, LIMITS)).toEqual({ width: 40, height: 20 });
    expect(fitImageSize(-50, 0.5, LIMITS)).toEqual({ width: 20, height: 40 });
  });

  it('çok ince uzun resimde üst sınır alt sınırdan önce gelir', () => {
    expect(fitImageSize(300, 100, LIMITS)).toEqual({ width: 600, height: 6 });
  });
});

describe('santimetre', () => {
  it.each([
    ['6,5', 6.5],
    ['6.5', 6.5],
    [' 12 ', 12],
    ['7 cm', 7],
  ])('"%s" okunur', (text, value) => {
    expect(parseCm(text)).toBe(value);
  });

  it.each(['', 'abc', '0', '-3', '1,2,3', '5e3'])('"%s" geçersizdir', (text) => {
    expect(parseCm(text)).toBeNull();
  });

  it('piksel, virgüllü ve tek haneli cm olarak yazılır', () => {
    expect(formatCm(cmToPx(6.5))).toBe('6,5');
    expect(formatCm(cmToPx(4))).toBe('4');
    expect(formatCm(200)).toBe('5,3');
  });
});
