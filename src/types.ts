/** UDF editörünün ortamdan bağımsız tipleri (SPEC udf-editor). */

export type UdfEditorFormat = 'udf' | 'pdf' | 'docx';

/** Sayfa kenar boşlukları (cm). */
export interface UdfEditorMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Şablon: paket yalnız gövde HTML'i ve etiketi bilir. */
export interface UdfEditorTemplate {
  /** Şablon anahtarı (ör. `son-tutanak`). */
  type: string;
  /** Kullanıcıya gösterilen ad (ör. "Son Tutanak"). */
  label: string;
  /** Düzenlenebilir gövde HTML'i. */
  html: string;
}

/** Kaydetme sonucu (port sözleşmesi). */
export interface UdfEditorSavedDocument {
  id: string;
  documentType: string;
  mimeType: string;
}

export interface UdfEditorSaveResult {
  document: UdfEditorSavedDocument;
  companions: UdfEditorSavedDocument[];
}

export interface UdfEditorExportInput {
  html: string;
  format: UdfEditorFormat;
  title?: string;
  margins?: Partial<UdfEditorMargins>;
}

export interface UdfEditorSaveInput {
  html: string;
  caseId?: string;
  documentType: string;
  companions?: Array<'pdf' | 'docx'>;
  margins?: Partial<UdfEditorMargins>;
}

export interface UdfEditorReplaceInput {
  documentId: string;
  html: string;
  companions?: Array<'pdf' | 'docx'>;
  margins?: Partial<UdfEditorMargins>;
}

/** Editörün dışarı verdiği imperative arayüz (kaydetme portal/uygulamada). */
export interface UdfEditorHandle {
  /** Dışa aktarılacak A4 HTML'i (UDF/PDF/DOCX girdisi). */
  exportHtml(): string;
  /** Flattened editable draft, including protected text markers, for template storage only. */
  exportTemplateHtml?(): string;
  /** Belgenin kenar boşlukları (cm). */
  getMargins(): UdfEditorMargins;
  /** İmleç konumuna düz metin/yer tutucu ekler (ör. `{{dosyaNo}}`). */
  insertText(text: string): void;
  /** Insert one immutable labeled atom at the selection; available only with inlineFields. */
  insertInlineField?(field: { key: string; label: string; block?: boolean }): void;
  /** İmlecin olduğu yere kutu koyar; yalnız `contentBoxes` verildiğinde vardır. */
  insertContentBox?(key: string): void;
  /** Düzenlenen gövde HTML'i (A4 sayfa sarmalı olmadan). */
  getHtml(): string;
}

/**
 * Ortam bağlantıları. Paket kendi içinde ağ çağrısı yapmaz.
 *
 * `.udf` içe aktarma ve `.udf` indirme paketin **sabit** özelliğidir
 * (tarayıcıda, port'suz). **PDF indir** düğmesi yerleşik tarayıcı print'ini
 * kullanır (sunucusuz; `printPdf` ile özel motor verilebilir); **DOCX indir**
 * `exportDocument` portuna bağlıdır. Şablon, dosya seçimi ve kaydetme gibi
 * ürüne özgü akışlar uygulamada kalır (imperative handle ile).
 */
export interface UdfEditorPort {
  /** DOCX → dosya baytları ("DOCX indir"). `exportDocument` yoksa DOCX düğmesi gizlenir. */
  exportDocument?: (input: UdfEditorExportInput) => Promise<Blob>;
  /**
   * Gösterilecek indirme düğmeleri (ayrı aç/kapa); varsayılan `['pdf', 'docx']`.
   * `'pdf'` → "PDF indir" (tarayıcı print'i), `'docx'` → "DOCX indir" (port gerekir).
   */
  exportFormats?: Array<'pdf' | 'docx'>;
  /**
   * "PDF indir" düğmesinin motoru. Verilmezse yerleşik tarayıcı print'i
   * (gizli iframe + `window.print`) kullanılır; RN/WebView gibi ortamlar kendi
   * motorunu verir (ör. `expo-print`).
   */
  printPdf?: (input: UdfEditorExportInput) => void | Promise<void>;
  /**
   * SPEC §10.5 — Belgeyi imzalar. Uygulama `exportUdfBytes` çıktısını
   * sağlayıcıya (ör. backend `POST /documents/sign-udf`, e-imza middleware,
   * mobil imza MSS) gönderir ve `sign.sgn` baytlarını döner; istemci
   * `attachUdfSignature` ile yapıştırıp imzalı `.udf` indirir. Verilmezse
   * "İmzala" eylemi gizlidir.
   */
  signDocument?: (input: {
    udf: Uint8Array;
  }) => Promise<{ signSgn: Uint8Array }>;
}
