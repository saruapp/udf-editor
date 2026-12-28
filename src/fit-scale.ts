/**
 * Responsive A4 sığdırma hesabı (UDF_EDITOR.md §2 — responsive editör).
 *
 * Layout gerçek A4 ölçüsünde (21×29.7cm) kalır; ekranda yalnız görsel
 * uniform scale uygulanır (CSS transform). Bu dosya yalnız ölçek matematiğini
 * taşır — DOM'a bağımlı değildir.
 */
export const A4_WIDTH_PX = 793.7008; // 21 cm @ 96 dpi
export const A4_HEIGHT_PX = 1122.5197; // 29.7 cm @ 96 dpi
export const FIT_MIN_SCALE = 0.25;

/**
 * Kullanılabilir genişliğe göre 0..1 arası ölçek; masaüstünde 1 (büyütme yok).
 * Geçersiz/negatif genişlikte güvenli varsayılan 1 döner.
 */
export function computeFitScale(availableWidth: number, pageWidth = A4_WIDTH_PX): number {
  if (!Number.isFinite(availableWidth) || availableWidth <= 0) return 1;
  return Math.max(FIT_MIN_SCALE, Math.min(1, availableWidth / pageWidth));
}
