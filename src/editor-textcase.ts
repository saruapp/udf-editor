/**
 * Türkçe harf dönüşümleri (UYAP "Yazı" grubu).
 *
 * `I/İ/ı/i` eşleşmesi Türkçe yerel ayarına göre yapılır; metin ve mevcut
 * karakter biçimleri korunur (dönüşüm yalnız karakterleri değiştirir).
 */

export type TextCaseMode =
  | 'lower'
  | 'upper'
  | 'capitalize'
  | 'toggle'
  | 'cycle';

const TR_LOWER: Record<string, string> = { I: 'ı', İ: 'i' };
const TR_UPPER: Record<string, string> = { i: 'İ', ı: 'I' };

export function toTurkishLower(value: string): string {
  return value
    .replace(/[Iİ]/g, (char) => TR_LOWER[char] ?? char)
    .toLocaleLowerCase('tr');
}

export function toTurkishUpper(value: string): string {
  return value
    .replace(/[iı]/g, (char) => TR_UPPER[char] ?? char)
    .toLocaleUpperCase('tr');
}

/** Her sözcüğün ilk harfi büyük, kalanı küçük (Türkçe). */
export function toTurkishCapitalize(value: string): string {
  return value.replace(/[^\s]+/gu, (word) => {
    const lower = toTurkishLower(word);
    return lower.charAt(0) ? toTurkishUpper(lower.charAt(0)) + lower.slice(1) : lower;
  });
}

/** Mevcut büyük/küçük durumu tersine çevirir (`İşÇi → iŞçİ`). */
export function toggleCase(value: string): string {
  return Array.from(value)
    .map((char) => {
      const lower = toTurkishLower(char);
      const upper = toTurkishUpper(char);
      return char === upper && char !== lower ? lower : upper;
    })
    .join('');
}

/** UYAP "Harf Modu Değiştir": küçük → BÜYÜK → Baş Harfler → küçük. */
export function cycleCase(value: string): string {
  if (value === toTurkishLower(value)) return toTurkishUpper(value);
  if (value === toTurkishUpper(value)) return toTurkishCapitalize(value);
  return toTurkishLower(value);
}

export function transformText(value: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'lower':
      return toTurkishLower(value);
    case 'upper':
      return toTurkishUpper(value);
    case 'capitalize':
      return toTurkishCapitalize(value);
    case 'toggle':
      return toggleCase(value);
    case 'cycle':
      return cycleCase(value);
    default:
      return value;
  }
}

/** Arama için Türkçe büyük/küçük harf katlama. */
export function foldTurkish(value: string): string {
  return toTurkishLower(value);
}
