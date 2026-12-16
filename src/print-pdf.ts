import {
  DOCUMENT_SPACING,
  injectTabStopScript,
  sanitizeEditorHtml,
  wrapEditorHtml,
} from 'js-udf-tools/browser';
import type { UdfEditorMargins } from './types';

/**
 * Yazdırma belgesi HTML'i: editör HTML'i güvenlik temizliğinden geçirilir,
 * editör A4 CSS'iyle sarılır ve tab durağı ölçüm betiği gömülür. Sunucu PDF
 * yoluyla aynı HTML'dir → sayfalama, `@page` marjları, Times zinciri ve tab
 * durakları tarayıcının kendi print motorunda korunur. Ağ çağrısı yoktur.
 */
export function buildPrintDocument(
  html: string,
  margins: UdfEditorMargins,
): string {
  const prepared = wrapEditorHtml(
    sanitizeEditorHtml(html.trim()),
    margins,
    DOCUMENT_SPACING,
  );
  return injectTabStopScript(prepared);
}

/**
 * Tarayıcının yazdırma diyaloğunu açar (gizli iframe + `window.print()`).
 *
 * `buildPrintDocument` çıktısı iframe'e yazılır; fontlar yüklendikten sonra
 * `expandUdfTabStops` sekme genişliklerini ölçer, ardından `print()` çağrılır.
 * `afterprint` olayında iframe kaldırılır. İframe kurulamazsa ya da
 * `contentWindow` yoksa hata ile reddeder.
 */
export function printDocument(
  html: string,
  margins: UdfEditorMargins,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = buildPrintDocument(html, margins);

    const cleanup = () => iframe.remove();

    iframe.addEventListener('load', () => {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) {
        cleanup();
        reject(new Error('Yazdırma çerçevesi yüklenemedi.'));
        return;
      }
      void (async () => {
        try {
          const fonts = (doc as Document & { fonts?: { ready?: Promise<unknown> } })
            .fonts;
          await fonts?.ready;
          (
            win as unknown as { expandUdfTabStops?: (root: Document) => void }
          ).expandUdfTabStops?.(doc);
          win.addEventListener('afterprint', cleanup, { once: true });
          win.focus();
          win.print();
          resolve();
        } catch (error) {
          cleanup();
          reject(
            error instanceof Error
              ? error
              : new Error('Yazdırma başlatılamadı.'),
          );
        }
      })();
    });

    document.body.appendChild(iframe);
  });
}
