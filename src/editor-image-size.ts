/** Resim boyutu hesabı (UDF_EDITOR.md §16). DOM'a bağımlı değildir. */
export interface ImageSize {
  width: number;
  height: number;
}

export interface ImageLimits {
  maxWidth: number;
  maxHeight: number;
}

export const MIN_IMAGE_EDGE_PX = 20;
const PX_PER_CM = 96 / 2.54;

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * İstenen genişliği oranı bozmadan sınırlara çeker (`ratio` = genişlik/yükseklik).
 * Çok ince resimde iki sınır çelişirse üst sınır geçerlidir: sayfa taşmaz.
 */
export function fitImageSize(width: number, ratio: number, limits: ImageLimits): ImageSize {
  const min = MIN_IMAGE_EDGE_PX * Math.max(1, ratio);
  const max = Math.min(limits.maxWidth, limits.maxHeight * ratio);
  const fitted = Math.min(Math.max(width, min), max);
  return { width: round(fitted), height: round(fitted / ratio) };
}

export function cmToPx(cm: number): number {
  return cm * PX_PER_CM;
}

/** `6,5`, `6.5` ya da `6,5 cm`; sıfır, eksi ve sayı olmayan değer `null`. */
export function parseCm(text: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:cm)?$/i.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  return value > 0 ? value : null;
}

export function formatCm(px: number): string {
  return String(Math.round((px / PX_PER_CM) * 10) / 10).replace('.', ',');
}
