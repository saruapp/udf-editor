import { Extension, Node, mergeAttributes } from '@tiptap/core';
import Paragraph from '@tiptap/extension-paragraph';
import Heading from '@tiptap/extension-heading';
import BulletList from '@tiptap/extension-bullet-list';
import OrderedList from '@tiptap/extension-ordered-list';
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TableView,
} from '@tiptap/extension-table';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { parsePageNumber } from 'js-udf-tools/browser';

/**
 * Şablon HTML'indeki `class` ve `style` öznitelikleri (ör. `.title`, `.info`,
 * `style="width:34%"`) TipTap şemasında varsayılan olarak korunmaz. Şablon
 * düzeni birebir görünsün diye paragraf/başlık/tablo düğümlerine eklenir.
 */
const templateAttributes = {
  class: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.getAttribute('class'),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.class ? { class: attributes.class as string } : {},
  },
  style: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.getAttribute('style'),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.style ? { style: attributes.style as string } : {},
  },
};

/**
 * Ölçü öznitelikleri (`measureAttributes`) ile yönetilen CSS özellikleri.
 *
 * Belgeden gelen `style` bu özelliklerden arındırılır; ölçü yalnız kendi
 * özniteliğinde durur (SPEC §9.85 Gerekçe C). Arınmazsa `applyParagraphStyle`
 * ile 0 yapılan değer eski `style` bildiriminden geri gelir.
 */
const MEASURE_STYLE_PROPERTIES = new Set([
  'line-height',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'text-indent',
  'tab-stops',
]);

/** `style` metninden ölçü bildirimlerini çıkarır; geriye kalanı döner. */
export function withoutMeasureStyle(style: string | null): string | null {
  if (!style) return null;
  const kept = style
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => {
      const property = part.slice(0, part.indexOf(':')).trim().toLowerCase();
      return !MEASURE_STYLE_PROPERTIES.has(property);
    });
  return kept.length ? kept.join('; ') : null;
}

/** Paragraf/başlık `style`'ı: ölçü bildirimleri ayrı özniteliklere ayrılır. */
const paragraphStyleAttribute = {
  style: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) =>
      withoutMeasureStyle(element.getAttribute('style')),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.style ? { style: attributes.style as string } : {},
  },
};

/**
 * Sayfa sonunda bölünen paragrafın, listenin ya da tablonun devamı işareti.
 *
 * Editör içi sayfalama (`editor-paginate.ts`) koyar. `pagesToExportHtml` parçaları
 * bu işarete bakarak birleştirir ve işareti çıktıdan siler.
 */
const flowAttributes = {
  continuation: {
    default: null as boolean | null,
    // Enter ile açılan paragraf yeni paragraftır, devam değildir.
    keepOnSplit: false,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-continuation') === 'true' ? true : null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.continuation ? { 'data-continuation': 'true' } : {},
  },
};

/**
 * Bölünen satırın ya da maddenin öbür sayfada boş kalan yerini dolduran
 * paragraf; parçalar birleşince silinir.
 */
const fillerAttribute = {
  filler: {
    default: null as boolean | null,
    keepOnSplit: false,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-filler') === 'true' ? true : null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.filler ? { 'data-filler': 'true' } : {},
  },
};

/** Sayfa sonunda bölünen liste, madde, tablo ve satırın devam işareti. */
export const SplitBlocks = Extension.create({
  name: 'splitBlocks',
  addGlobalAttributes: () => [
    {
      types: ['bulletList', 'orderedList', 'listItem', 'table', 'tableRow'],
      attributes: flowAttributes,
    },
  ],
});

/** Paragraf ölçü öznitelikleri (satır aralığı, aralıklar, girintiler). */
const measureAttributes = {
  lineHeight: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.lineHeight || null,
    renderHTML: () => ({}),
  },
  spaceBefore: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.marginTop || null,
    renderHTML: () => ({}),
  },
  spaceAfter: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.marginBottom || null,
    renderHTML: () => ({}),
  },
  indentLeft: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.marginLeft || null,
    renderHTML: () => ({}),
  },
  indentRight: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.marginRight || null,
    renderHTML: () => ({}),
  },
  indentFirst: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.style?.textIndent || null,
    renderHTML: () => ({}),
  },
  tabStops: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-tab-stops') ||
      element.style?.getPropertyValue('tab-stops') ||
      null,
    renderHTML: () => ({}),
  },
};

/** Paragraf ölçülerini + TextAlign stilini tek `style` değerinde birleştirir. */
function paragraphHtml(
  tag: 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6',
  node: { attrs: Record<string, unknown> },
  HTMLAttributes: Record<string, unknown>,
): import('@tiptap/pm/model').DOMOutputSpec {
  const { style: baseStyle, ...rest } = HTMLAttributes;
  const parts: string[] = [];
  if (typeof baseStyle === 'string' && baseStyle) parts.push(baseStyle);
  if (node.attrs.lineHeight) parts.push(`line-height:${node.attrs.lineHeight}`);
  if (node.attrs.spaceBefore) parts.push(`margin-top:${node.attrs.spaceBefore}`);
  if (node.attrs.spaceAfter) parts.push(`margin-bottom:${node.attrs.spaceAfter}`);
  if (node.attrs.indentLeft) parts.push(`margin-left:${node.attrs.indentLeft}`);
  if (node.attrs.indentRight) parts.push(`margin-right:${node.attrs.indentRight}`);
  if (node.attrs.indentFirst) parts.push(`text-indent:${node.attrs.indentFirst}`);
  // `tab-stops` standart dışı bir CSS özelliğidir; `style.cssText` ile
  // serileştirilirken Chromium tarafından atılır. Bu yüzden `data-*` olarak
  // taşınır ve dışa aktarımda `style`a çevrilir (editor-pages).
  const attributes: Record<string, unknown> = parts.length
    ? { ...rest, style: parts.join('; ') }
    : { ...rest };
  if (node.attrs.tabStops) attributes['data-tab-stops'] = node.attrs.tabStops;
  return [tag, mergeAttributes(attributes), 0];
}

export const TemplateParagraph = Paragraph.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...templateAttributes,
      ...paragraphStyleAttribute,
      ...measureAttributes,
      ...flowAttributes,
      ...fillerAttribute,
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    return paragraphHtml('p', node, HTMLAttributes);
  },
});

export const TemplateHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...templateAttributes,
      ...paragraphStyleAttribute,
      ...measureAttributes,
      ...flowAttributes,
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const level = node.attrs.level as number;
    return paragraphHtml(`h${level}` as 'h1', node, HTMLAttributes);
  },
});

/** Genişliği kalkan sütunun eski genişliğini ekrandan da siler; Tiptap bırakıyor. */
class TemplateTableView extends TableView {
  update(node: ProseMirrorNode): boolean {
    for (const column of Array.from(this.colgroup.children) as HTMLElement[]) {
      column.style.removeProperty('width');
    }
    return super.update(node);
  }
}

export const TemplateTable = Table.extend({
  addOptions() {
    return { ...this.parent!(), View: TemplateTableView };
  },
  addAttributes() {
    return { ...this.parent?.(), ...templateAttributes };
  },
});

export const TemplateTableRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), ...templateAttributes };
  },
});

/**
 * Sütun genişliğinin kesirini korur. Tiptap tam piksele indirir; dar hücrede bu,
 * satırı UYAP'tan bir sözcük önce böldürebilir.
 */
function cellAttributes(parent: Record<string, unknown> | undefined) {
  const own = (parent?.colwidth ?? {}) as {
    parseHTML?: (element: HTMLElement) => unknown;
  };
  return {
    ...parent,
    ...templateAttributes,
    colwidth: {
      ...own,
      parseHTML: (element: HTMLElement) => {
        const widths = element.getAttribute('colwidth')?.split(',').map(Number);
        return widths?.length && widths.every((width) => Number.isFinite(width))
          ? widths
          : (own.parseHTML?.(element) ?? null);
      },
    },
  };
}

export const TemplateTableCell = TableCell.extend({
  addAttributes() {
    return cellAttributes(this.parent?.());
  },
});

export const TemplateTableHeader = TableHeader.extend({
  addAttributes() {
    return cellAttributes(this.parent?.());
  },
});

/**
 * UYAP Editör sayfa modeli.
 *
 * Belge **gerçek A4 sayfalardan** oluşur: her `page` düğümü kenar boşlukları
 * uygulanmış ayrı bir kâğıttır. Üstbilgi/altbilgi sayfaya aittir; yeni sayfa
 * açıldığında kopyalanır (Word davranışı).
 *
 * js-udf-tools karşılığı: `<header>`, `<footer>` ve "Yeni sayfa" ile konan
 * sınırlarda `page-break-before: always` (`pagesToExportHtml`).
 */
export const Page = Node.create({
  name: 'page',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes() {
    return {
      // "Yeni sayfa" ile elle oluşturulan sayfa sınırı: sayfalama yukarı
      // reflow'da bu sınırı kaldırmaz (Word'deki manuel sayfa sonu gibi).
      // UDF'ye yalnız bu sınırlar kesme olarak yazılır (`pagesToExportHtml`).
      manualBreak: {
        default: null as boolean | null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-manual-break') === 'true' ? true : null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.manualBreak ? { 'data-manual-break': 'true' } : {},
      },
      // İlk paragrafın önceki sayfada kalan üst boşluğu (pt). Sayfalama koyar;
      // dosyaya yazılmaz (`editor-paginate.ts` → `spaceLeftAbove`).
      spaceLeft: {
        default: null as number | null,
        parseHTML: (element: HTMLElement) =>
          Number(element.getAttribute('data-space-left')) || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.spaceLeft ? { 'data-space-left': String(attributes.spaceLeft) } : {},
      },
    };
  },
  parseHTML: () => [{ tag: 'section[data-page]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'section',
    mergeAttributes(HTMLAttributes, {
      'data-page': 'true',
      class: 'uyap-page',
    }),
    0,
  ],
});

/** Belge yalnızca sayfalardan oluşur (en az bir sayfa). */
export const EditorDocument = Node.create({
  name: 'doc',
  topNode: true,
  content: 'page+',
});

/** Üst/alt bilgideki sayfa numarası (`data-page-number` JSON'ı, UDF öznitelikleri). */
const pageNumberAttribute = {
  default: null as string | null,
  parseHTML: (element: HTMLElement) => {
    const value = element.getAttribute('data-page-number');
    if (parsePageNumber(value)) return value;
    // PDF ve Word'den dönüştürülen alt bilgide yalnız belirteç bulunur.
    const spec = element.getAttribute('data-page-number-spec');
    return spec ? JSON.stringify({ 'pageNumber-spec': spec }) : null;
  },
  renderHTML: ({ pageNumber }: Record<string, unknown>) =>
    pageNumber ? { 'data-page-number': pageNumber as string } : {},
};

export const DocumentHeader = Node.create({
  name: 'documentHeader',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes: () => ({ pageNumber: pageNumberAttribute }),
  parseHTML: () => [{ tag: 'header' }],
  renderHTML: ({ HTMLAttributes }) => [
    'header',
    mergeAttributes(HTMLAttributes),
    0,
  ],
});

export const DocumentFooter = Node.create({
  name: 'documentFooter',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes: () => ({ pageNumber: pageNumberAttribute }),
  parseHTML: () => [{ tag: 'footer' }],
  renderHTML: ({ HTMLAttributes }) => [
    'footer',
    mergeAttributes(HTMLAttributes),
    0,
  ],
});


/** UYAP madde işareti türü → CSS list-style-type. */
export const BULLET_TYPE_CSS: Record<string, string> = {
  // UYAP'ın kendi yazdığı dolu daire.
  BULLET_TYPE_ELLIPSE: 'disc',
  BULLET_TYPE_CIRCLE: 'disc',
  BULLET_TYPE_SQUARE: 'square',
  BULLET_TYPE_SQUARE_HOLLOW: 'circle',
  BULLET_TYPE_RECTANGLE: 'square',
  BULLET_TYPE_RECTANGLE_D: 'circle',
  BULLET_TYPE_ARROW: '"→"',
  BULLET_TYPE_DIAMOND: '"◆"',
  BULLET_TYPE_DIAMOND_2: '"◆"',
  BULLET_TYPE_TRIANGLE: '"▸"',
  BULLET_TYPE_TRIANGLE_RIGHT: '"▸"',
};

/** UYAP numara biçimi → CSS list-style-type. */
export const NUMBER_TYPE_CSS: Record<string, string> = {
  NUMBER_TYPE_NUMBER_DOT: 'decimal',
  NUMBER_TYPE_NUMBER_DASH: 'decimal',
  NUMBER_TYPE_NUMBER_TRE: 'decimal',
  NUMBER_TYPE_NUMBER_PARANTHESE: 'decimal',
  NUMBER_TYPE_NUMBER_DOT_3: 'decimal',
  NUMBER_TYPE_ROMAN_BIG_DOT: 'upper-roman',
  NUMBER_TYPE_ROMAN_SMALL_DOT: 'lower-roman',
  NUMBER_TYPE_CHAR_BIG_DOT: 'upper-alpha',
  NUMBER_TYPE_CHAR_SMALL_DOT: 'lower-alpha',
  NUMBER_TYPE_CHAR_SMALL_PARANTHESE: 'lower-alpha',
  // Eski sürümde hazırlanmış taslaklardaki adlar.
  NUMBER_TYPE_LATIN_BIG_DOT: 'upper-alpha',
  NUMBER_TYPE_LATIN_SMALL_DOT: 'lower-alpha',
  NUMBER_TYPE_LATIN_SMALL_PARANTHESE: 'lower-alpha',
};

/** Madde listesi: `data-bullet-type` + CSS işaret türü. */
export const TypedBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      bulletType: {
        default: null as string | null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-bullet-type'),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.bulletType
            ? { 'data-bullet-type': attributes.bulletType as string }
            : {},
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const bulletType = node.attrs.bulletType as string | null;
    const style = bulletType ? BULLET_TYPE_CSS[bulletType] : undefined;
    return [
      'ul',
      mergeAttributes(HTMLAttributes, style ? { style: `list-style-type:${style}` } : {}),
      0,
    ];
  },
});

/** Numaralı liste: `data-number-type` + CSS numara türü + `start`. */
export const TypedOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      numberType: {
        default: null as string | null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-number-type'),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.numberType
            ? { 'data-number-type': attributes.numberType as string }
            : {},
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const numberType = node.attrs.numberType as string | null;
    const style = numberType ? NUMBER_TYPE_CSS[numberType] : undefined;
    return [
      'ol',
      mergeAttributes(HTMLAttributes, style ? { style: `list-style-type:${style}` } : {}),
      0,
    ];
  },
});
