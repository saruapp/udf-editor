/**
 * Kullanıcının girdiği adresi editör linki (`href`) için normalize eder.
 *
 * - `http://`, `https://`, `mailto:` korunur.
 * - `@` içeren düz adres `mailto:` olur.
 * - Şemasız alan adı/yol `https://` ile tamamlanır.
 * - `javascript:`, `data:`, `vbscript:` ve diğer şemalar reddedilir (`null`).
 * - Boş girdi `null` (çağıran linki kaldırır).
 */
export function normalizeLinkHref(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^(javascript|data|vbscript):/i.test(raw)) return null;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(raw)) return raw;
  if (/^https?:\/\/[^\s]+$/i.test(raw)) return raw;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return `mailto:${raw}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  return `https://${raw}`;
}
