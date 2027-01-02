# udf-editor

![npm total downloads](https://img.shields.io/npm/dt/udf-editor.svg)

UYAP/UDF belgeleri için tarayıcıda çalışan, düzenlenebilir **A4 belge editörü** (React + Tiptap).

SARU: [saruapp.tech/open-source/udf-editor](https://saruapp.tech/open-source/udf-editor)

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
  /** 'PDF indir' motoru; yoksa yerleşik tarayıcı print'i (sunucusuz; RN vb. için override). */
  printPdf?: (input: UdfEditorExportInput) => void | Promise<void>;
  /**
   * Belgeyi imzalar: dışa aktarılan UDF'yi sağlayıcıya (backend `POST /documents/sign-udf`,
   * e-imza middleware, mobil imza MSS) gönderir ve `sign.sgn` baytlarını döner.
   * Verilmezse "İmzala" düğmesi gizlidir. İstemci imzayı yapıştırıp `<başlık>-imzali.udf` indirir.
   */
  signDocument?: (input: { udf: Uint8Array }) => Promise<{ signSgn: Uint8Array }>;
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

Üst barda **Yeni belge · UDF İçe Aktar · PDF indir · DOCX indir · İmzala · UDF indir**
bulunur. **UDF İçe Aktar** ve **UDF indir** sabittir. **PDF indir** (tarayıcı
print'i — sunucusuz; `printPdf` ile özel motor) ve **DOCX indir** (port)
`port.exportFormats` (varsayılan `['pdf', 'docx']`) ile açılıp kapatılır.
**İmzala** yalnız `port.signDocument` verildiğinde görünür.

## İçe aktarma

```ts
import { importUdfFile } from 'udf-editor';

const { html, margins, signature } = await importUdfFile(file);
// signature?: { signerName?, signingTime?, serialNumber?, qualified?, signerCount,
//               signers: Array<{ signerName?, signingTime?, serialNumber?, qualified? }> }
// İmza bloğu düzenlenebilir gövdeye girmez. Değişiklik yapmadan UDF indirince
// orijinal baytlar (imzalar) korunur; düzenleme imzayı düşürür.
```

İmzalı `.udf` açıldığında editör üstünde bilgi çubuğu (tüm imzalayanlar,
zaman, nitelikli elektronik sertifika) gösterilir; içerik veya kenar boşluğu
değiştirilirse "Düzenleme imzayı geçersiz kılar" uyarısı çıkar. `onImported`
geri çağrısı `signature` özetini de taşır.

İmzalı belgede değişiklik yapmadan "İmzala" denirse mevcut imzalar korunur ve
yeni imza eklenir (eş-imza); imza eklemek belgeyi "değiştirilmiş" yapmaz.

## Geliştirme

```bash
npm run test
npm run build
npm run release patch   # sürüm + tag + push (CI npm publish eder)
```

[MIT + NO CLAUDE (MITNC-1.0)](https://github.com/the-shop/mitnc) — [`LICENSE`](./LICENSE)
