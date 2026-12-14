import { parseUdf, renderUdfHtml } from 'js-udf-tools/browser';
import { bodyOfDocument, marginsFromDocumentHtml } from './document-udf-html';
import type { UdfEditorMargins } from './types';

/** `.udf` içe aktarımının editör girdisi. */
export interface ImportedUdfDocument {
  /** Düzenlenebilir gövde HTML'i (üst/alt bilgi dahil). */
  html: string;
  /** Belgenin kendi kenar boşlukları (cm). */
  margins: UdfEditorMargins;
}

/**
 * UDF baytları → editör belgesi.
 *
 * UDF ayrıştırılır, akış (`flow`) HTML'e çevrilir ve gövdesi alınır; kenar
 * boşlukları render çıktısındaki `@page` kuralından okunur. Böylece tarayıcıda
 * düzenleme, sunucu görüntüleyicisiyle aynı içeriği görür.
 */
export async function importUdfDocument(
  bytes: Uint8Array | ArrayBuffer,
): Promise<ImportedUdfDocument> {
  const document = await parseUdf(bytes);
  const html = renderUdfHtml(document, { layout: 'flow' });
  return {
    html: bodyOfDocument(html),
    margins: marginsFromDocumentHtml(html),
  };
}

/** Tarayıcıda seçilen `.udf` dosyasını içe aktarır. */
export async function importUdfFile(file: Blob): Promise<ImportedUdfDocument> {
  return importUdfDocument(new Uint8Array(await file.arrayBuffer()));
}

/**
 * Ham `	` metinlerini `<span class="udf-tab">` düğümlerine çevirir.
 *
 * Editör Tiptap `UdfTab` atomu bu span'i tanır; böylece sekme genişliği
 * `data-tab-stops` duraklarına göre ölçülerek hizalanır.
 */
export function prepareTabText(html: string): string {
  if (!html.includes('	')) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current.nodeValue?.includes('	')) nodes.push(current as Text);
    current = walker.nextNode();
  }
  for (const node of nodes) {
    const parts = (node.nodeValue ?? '').split('	');
    const fragment = document.createDocumentFragment();
    parts.forEach((part, index) => {
      if (index > 0) {
        const span = document.createElement('span');
        span.className = 'udf-tab';
        span.appendChild(document.createTextNode('	'));
        fragment.appendChild(span);
      }
      if (part) fragment.appendChild(document.createTextNode(part));
    });
    node.parentNode?.replaceChild(fragment, node);
  }
  return template.innerHTML;
}
