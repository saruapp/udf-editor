import {
  DOCUMENT_SPACING,
  htmlToUdfBytes,
  isEmbeddableImageSource,
  sanitizeEditorHtml,
  wrapEditorHtml,
} from 'js-udf-tools/browser';
import type { UdfEditorMargins } from './types';

/**
 * `.udf` dışa aktarımı: editör HTML'i → UDF baytları (tarayıcıda).
 *
 * HTML güvenlik temizliğinden geçirilir (`sanitizeEditorHtml`), editör A4
 * CSS'iyle sarılır (`wrapEditorHtml`) ve `js-udf-tools` dönüştürücüsüyle UDF
 * ZIP'ine yazılır — backend `editor-export` boru hattıyla aynı çıktı. Ağ
 * çağrısı yoktur; geçersiz girdi için fırlatılan hata çağırana iletilir.
 *
 * @param html Düzenlenebilir gövde HTML'i (sayfa işaretleri dahil)
 * @param margins Sayfa kenar boşlukları (cm)
 * @returns UDF ZIP baytları (`application/udf`)
 */
export async function exportUdfBytes(
  html: string,
  margins: UdfEditorMargins,
): Promise<Uint8Array> {
  const prepared = wrapEditorHtml(
    sanitizeEditorHtml(html.trim()),
    margins,
    DOCUMENT_SPACING,
  );
  return htmlToUdfBytes(prepared, { margins });
}

/**
 * UDF'e konamayan resimler için kullanıcı uyarısı (docs/UDF_EDITOR.md §15).
 *
 * Uzak adresli (ör. internet sayfasından yapıştırılan) ya da verisi bozuk resim
 * belgeye yazılmaz; belge açılır durumda iner. Eksik resim yoksa boş metin döner.
 */
export function missingImagesNotice(html: string): string {
  const missing = (html.match(/<img\b[^>]*>/gi) ?? []).filter(
    (tag) => !isEmbeddableImageSource(/\ssrc="([^"]*)"/i.exec(tag)?.[1] ?? ''),
  ).length;
  if (missing === 0) return '';
  return missing === 1
    ? ' Bir resim belgeye eklenemedi.'
    : ` ${missing} resim belgeye eklenemedi.`;
}

/**
 * Değişiklik yoksa içe aktarılan **orijinal UDF baytlarını** (imzalıysa
 * `sign.sgn` dahil) aynen mi döndüreceğiz?
 *
 * - `dirty` (içerik düzenlendi) → `null`: baytlar yeniden üretilir (imza düşer;
 *   UYAP davranışı ve mevcut uyarı bunu söyler).
 * - Kenar boşlukları içe aktarım anındakiyle aynı olmalı (`pageFormat`).
 * - Orijinal bayt yoksa (yeni/imzasız belge) → `null`.
 */
/** İki kenar boşluğu kümesi birebir aynı mı? (cm) */
export function marginsEqual(a: UdfEditorMargins, b: UdfEditorMargins): boolean {
  return (
    a.top === b.top && a.bottom === b.bottom && a.left === b.left && a.right === b.right
  );
}

export function preservedUdfBytes(options: {
  dirty: boolean;
  original: Uint8Array | null;
  margins: UdfEditorMargins;
  originalMargins: UdfEditorMargins | null;
}): Uint8Array | null {
  const { dirty, original, margins, originalMargins } = options;
  if (dirty || !original || !originalMargins) return null;
  return marginsEqual(margins, originalMargins) ? original : null;
}
