import {
  DOCUMENT_SPACING,
  htmlToUdfBytes,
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
