import { parseUdf, renderUdfHtml, type UdfSignerSummary } from 'js-udf-tools/browser';
import { bodyOfDocument, marginsFromDocumentHtml } from './document-udf-html';
import type { UdfEditorMargins } from './types';

/**
 * SPEC §10.3 — İmzalı UDF'den UI'a güvenli imza özeti (ham bayt taşımaz).
 */
export interface UdfSignatureSigner {
  signerName?: string;
  signingTime?: string;
  serialNumber?: string;
  qualified?: boolean;
}

export interface UdfSignatureView extends UdfSignatureSigner {
  signerCount: number;
  /** Tüm imzalayanlar (çok imzalı belgelerde `signerInfos` sırasıyla). */
  signers: UdfSignatureSigner[];
}

/** `.udf` içe aktarımının editör girdisi. */
export interface ImportedUdfDocument {
  /**
   * Düzenlenebilir gövde HTML'i (üst/alt bilgi ve sayfa ayarı işareti dahil;
   * imza bloğu içermez).
   */
  html: string;
  /** Belgenin kendi kenar boşlukları (cm). */
  margins: UdfEditorMargins;
  /** SPEC §10.3: belge imzalıysa imza özeti; imzasız UDF'de tanımsız. */
  signature?: UdfSignatureView;
}

/**
 * UDF baytları → editör belgesi.
 *
 * UDF ayrıştırılır, akış (`flow`) HTML'e çevrilir ve gövdesi alınır; kenar
 * boşlukları render çıktısındaki `@page` kuralından okunur. Böylece tarayıcıda
 * düzenleme, sunucu görüntüleyicisiyle aynı içeriği görür.
 *
 * SPEC §10.3: `parseUdf` imza metadata'sı döndürürse `signature` özeti
 * (ilk imzalayanın CN/seri/zaman/qualified bilgisi + `signerCount` + tüm
 * imzalayanların listesi `signers`) eklenir; render `showSignature: false`
 * ile çağrılır (imza bloğu düzenlenebilir gövdeye girmez). İmzasız belgede
 * `signature` tanımsızdır.
 */
export async function importUdfDocument(
  bytes: Uint8Array | ArrayBuffer,
): Promise<ImportedUdfDocument> {
  const document = await parseUdf(bytes);
  const html = renderUdfHtml(document, { layout: 'flow', showSignature: false });
  const signature = document.signature
    ? signatureView(document.signature.signers)
    : undefined;
  return {
    html: bodyOfDocument(html),
    margins: marginsFromDocumentHtml(html),
    ...(signature ? { signature } : {}),
  };
}

function toSignerView(signer: UdfSignerSummary): UdfSignatureSigner {
  return {
    ...(signer.commonName ? { signerName: signer.commonName } : {}),
    ...(signer.signingTime ? { signingTime: signer.signingTime } : {}),
    ...(signer.serialNumber ? { serialNumber: signer.serialNumber } : {}),
    ...(signer.qualified !== undefined ? { qualified: signer.qualified } : {}),
  };
}

function signatureView(signers: UdfSignerSummary[]): UdfSignatureView {
  const views = signers.map(toSignerView);
  const first = views[0] ?? {};
  return {
    ...first,
    signerCount: views.length,
    signers: views,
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
/** Metin düğümü zaten bir `span.udf-tab` içinde mi? (İç içe sarma olmasın.) */
function insideUdfTab(node: Text): boolean {
  let parent = node.parentElement;
  while (parent) {
    if (parent.classList.contains('udf-tab')) return true;
    parent = parent.parentElement;
  }
  return false;
}

export function prepareTabText(html: string): string {
  if (!html.includes('	')) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current.nodeValue?.includes('	') && !insideUdfTab(current as Text)) {
      nodes.push(current as Text);
    }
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
