# udf-editor

UYAP/UDF belgeleri için tarayıcıda çalışan, düzenlenebilir **A4 belge editörü** (React + Tiptap).

- Gerçek A4 sayfalar, üst/alt bilgi, tablo, resim, liste, yazı/paragraf biçimi
- Geri al / yinele, ara-değiştir, sayfa yapısı
- `.udf` **içe aktarma** (UDF → düzenlenebilir gövde)
- Ortam bağımsız: ağ çağrısı yapmaz; dışa aktarma/kaydetme/şablon **port** ile gelir

## Kurulum

```bash
npm i udf-editor
```

```tsx
import { UdfEditor } from 'udf-editor';
import 'udf-editor/styles.css';

<UdfEditor
  initialHtml="<p>Merhaba</p>"
  port={{
    exportDocument: async ({ html, format }) => {
      const response = await fetch(`/api/convert?format=${format}`, {
        method: 'POST',
        body: html,
      });
      return response.blob();
    },
  }}
/>
```

## Port sözleşmesi

Paket **yalnız editörü** bilir: yeni belge, `.udf` içe aktarma ve indirme.
Şablon, dosya seçimi, belge türü ve kaydetme gibi ürüne özgü akışlar uygulamada
kalır; kaydetmek için bileşenin imperative handle'ı kullanılır.

```ts
interface UdfEditorPort {
  /** PDF/DOCX → dosya baytları (indirme). `format: 'udf'` buraya gelmez. */
  exportDocument?: (input: {
    html: string;
    format: 'udf' | 'pdf' | 'docx';
    title?: string;
    margins?: Partial<UdfEditorMargins>;
  }) => Promise<Blob>;
  /** Gösterilecek indirme biçimleri (ayrı aç/kapa); varsayılan ['pdf', 'docx']. */
  exportFormats?: Array<'pdf' | 'docx'>;
  /**
   * PDF motoru. 'print' → tarayıcı print'i (sunucusuz "PDF yazdır");
   * 'download' → exportDocument ("PDF indir"); fonksiyon → özel motor (RN vb.).
   * Varsayılan: exportDocument varsa 'download', yoksa 'print'.
   */
  pdfExport?: 'print' | 'download' | ((input: UdfEditorExportInput) => void | Promise<void>);
}

interface UdfEditorHandle {
  exportHtml(): string;
  getMargins(): UdfEditorMargins;
}
```

```tsx
const ref = useRef<UdfEditorHandle>(null);
<UdfEditor ref={ref} port={port} />
// Kaydet (uygulamada):
await saveCase({ html: ref.current!.exportHtml(), margins: ref.current!.getMargins() });
```

Üst barda **Yeni belge · UDF İçe Aktar · UDF indir** her zaman bulunur (`.udf`
içe/dışa aktarma paketin sabit, tarayıcıda çalışan özelliğidir). **PDF / DOCX**
düğmeleri `port.exportFormats` (varsayılan `['pdf', 'docx']`) izin verdiğinde
görünür. PDF düğmesi `pdfExport` motoruna göre **PDF yazdır** (yerleşik tarayıcı
print'i veya özel fonksiyon) ya da **PDF indir** (`exportDocument`) olur.

## İçe aktarma

```ts
import { importUdfFile } from 'udf-editor';

const { html, margins } = await importUdfFile(file);
```

## Geliştirme

```bash
npm run test
npm run build
npm run release patch   # sürüm + tag + push (CI npm publish eder)
```

MIT
