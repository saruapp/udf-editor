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
  /** Belgenin kenar boşlukları (cm). */
  getMargins(): UdfEditorMargins;
  /** İmleç konumuna düz metin/yer tutucu ekler (ör. `{{dosyaNo}}`). */
  insertText(text: string): void;
  /** Düzenlenen gövde HTML'i (A4 sayfa sarmalı olmadan). */
  getHtml(): string;
}

/**
 * PDF üretim yolu (`'pdf'` biçimi açıkken):
 * - `'print'`: yerleşik tarayıcı print'i (gizli iframe + `window.print`) — sunucusuz.
 * - `'download'`: `exportDocument` üzerinden "PDF indir".
 * - fonksiyon: özel motor (ör. RN/WebView'de `expo-print`).
 */
export type UdfEditorPdfExport =
  | 'print'
  | 'download'
  | ((input: UdfEditorExportInput) => void | Promise<void>);

/**
 * Ortam bağlantıları. Paket kendi içinde ağ çağrısı yapmaz.
 *
 * `.udf` içe aktarma, `.udf` indirme ve (varsayılan) PDF yazdırma paketin
 * içindedir (tarayıcıda, port'suz). PDF indirme/DOCX indirme ile
 * şablon, dosya seçimi ve kaydetme gibi ürüne özgü akışlar uygulamada kalır
 * (imperative handle ile).
 */
export interface UdfEditorPort {
  /**
   * PDF/DOCX → dosya baytları (indirme). `format: 'udf'` buraya çağrılmaz
   * (paket `.udf`'i kendi üretir). DOCX düğmesi için gereklidir.
   */
  exportDocument?: (input: UdfEditorExportInput) => Promise<Blob>;
  /** Gösterilecek indirme biçimleri (ayrı aç/kapa); varsayılan `['pdf', 'docx']`. */
  exportFormats?: Array<'pdf' | 'docx'>;
  /**
   * PDF motoru; varsayılan: `exportDocument` varsa `'download'`, yoksa `'print'`.
   * `'print'` her zaman yerleşik tarayıcı print'ini kullanır.
   */
  pdfExport?: UdfEditorPdfExport;
}
