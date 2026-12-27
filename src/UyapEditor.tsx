import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {
  AArrowDown,
  AArrowUp,
  ALargeSmall,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ChevronDown,
  ClipboardCopy,
  ClipboardPaste,
  Columns3,
  Eraser,
  FileDown,
  FilePlus2,
  FileType,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListTree,
  Link2,
  Minus,
  PanelBottom,
  PanelTop,
  Printer,
  Redo2,
  RemoveFormatting,
  Rows3,
  Paintbrush,
  Pilcrow,
  Ruler,
  Save,
  Settings2,
  Scissors,
  Search,
  SeparatorHorizontal,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
} from 'lucide-react';
import type { UdfEditorFormat, UdfEditorHandle, UdfEditorMargins, UdfEditorPort } from './types';
import {
  importUdfDocument,
  prepareTabText,
  type UdfSignatureSigner,
  type UdfSignatureView,
} from './udf-import';
import {
  exportUdfBytes,
  marginsEqual,
  missingImagesNotice,
  preservedUdfBytes,
} from './udf-export';
import { printDocument } from './print-pdf';
import { UdfTab } from './editor-tab';
import { attachUdfSignature, expandUdfTabStops } from 'js-udf-tools/browser';
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Input,
  PageHeader,
  Select,
  WorkspaceDialog,
} from './ui';
import {
  DocumentFooter,
  DocumentHeader,
  EditorDocument,
  Page,
  TemplateHeading,
  TemplateParagraph,
  TypedBulletList,
  TypedOrderedList,
  TemplateTable,
  TemplateTableCell,
  TemplateTableHeader,
  TemplateTableRow,
} from './editor-nodes';
import { EMPTY_DOCUMENT, findTemplate, templateToDocument } from './editor-templates';
import { pagesToExportHtml } from './editor-pages';
import {
  canJoinContinuationUp,
  canPullParagraphUp,
  continuationJoinOffset,
  findPageFreeSpace,
  findPaginationOverflow,
  movedCursorPosition,
  paginationMoveStart,
  shouldJoinPulledBlock,
  snapTextSplitIndex,
  wholeBlockFits,
  type PaginationChild,
} from './editor-pagination';
import { ImageSizeBox } from './ImageSizeBox';
import { DecorationSync } from './editor-decorations';
import { DocumentImage } from './editor-image';
import { RibbonGroup } from './RibbonGroup';
import { DropdownMenu, MenuItem } from './DropdownMenu';
import { FontPicker } from './FontPicker';
import { normalizeLinkHref } from './editor-link';
import { LIST_PATTERNS, type ListLevelType } from './editor-list-patterns';
import {
  EMPTY_PARAGRAPH_PROPERTIES,
  cmToPt,
  paragraphStylePatch,
  readParagraphProperties,
  tabStopsCssValue,
  tabStopsToCm,
  type ParagraphProperties,
} from './editor-paragraph';
import { EditorRuler, type RulerIndents } from './editor-ruler';
import { columnResizingPluginKey } from '@tiptap/pm/tables';
import { canJoin } from '@tiptap/pm/transform';
import { useFitScale } from './use-fit-scale';
import { DEFAULT_FONT_FAMILY, QUICK_FONT_FAMILIES, UYAP_FONT_FAMILIES } from './editor-fonts';
import { MAIN_COLORS, paletteRows } from './editor-colors';
import { transformText, type TextCaseMode } from './editor-textcase';
import {
  applyFormat,
  applyParagraphStyle,
  applyTextCase,
  captureFormat,
  copySelection,
  cutSelection,
  indentParagraph,
  matchesFor,
  pasteClipboard,
  replaceAllMatches,
  selectMatch,
  type CapturedFormat,
} from './editor-commands';

/** A4 varsayılan kenar boşlukları (cm) — sağ/sol 1.5 (istenen). */
const DEFAULT_MARGINS: UdfEditorMargins = {
  top: 2.5,
  bottom: 2.5,
  left: 1.5,
  right: 1.5,
};

/** js-udf-tools birimleri `pt`; yeni metin 12pt başlar. */
const DEFAULT_FONT_SIZE = '12pt';

/** UYAP 5.4.20 punto listesi (17 seçenek). */
const FONT_SIZE_PT = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

/** UYAP madde işareti türleri (6). */
const BULLET_TYPES = [
  { value: 'BULLET_TYPE_CIRCLE', label: 'Dolu daire' },
  { value: 'BULLET_TYPE_SQUARE', label: 'Dolu kare' },
  { value: 'BULLET_TYPE_SQUARE_HOLLOW', label: 'Boş kare' },
  { value: 'BULLET_TYPE_ARROW', label: 'Ok' },
  { value: 'BULLET_TYPE_DIAMOND', label: 'Baklava' },
  { value: 'BULLET_TYPE_TRIANGLE_RIGHT', label: 'Sağ üçgen' },
];

/** UYAP numara biçimleri (8). */
const NUMBER_TYPES = [
  { value: 'NUMBER_TYPE_NUMBER_DOT', label: '1.' },
  { value: 'NUMBER_TYPE_NUMBER_DASH', label: '1-' },
  { value: 'NUMBER_TYPE_NUMBER_PARANTHESE', label: '1)' },
  { value: 'NUMBER_TYPE_ROMAN_BIG_DOT', label: 'I.' },
  { value: 'NUMBER_TYPE_LATIN_BIG_DOT', label: 'A.' },
  { value: 'NUMBER_TYPE_LATIN_SMALL_PARANTHESE', label: 'a)' },
  { value: 'NUMBER_TYPE_LATIN_SMALL_DOT', label: 'a.' },
  { value: 'NUMBER_TYPE_ROMAN_SMALL_DOT', label: 'i.' },
];

const TEXT_CASE_OPTIONS: Array<{ value: TextCaseMode; label: string }> = [
  { value: 'lower', label: 'küçük harf' },
  { value: 'upper', label: 'BÜYÜK HARF' },
  { value: 'capitalize', label: 'Her Sözcüğü Büyük' },
  { value: 'toggle', label: 'büyük/küçük dönüştür' },
  { value: 'cycle', label: 'Harf Modu Değiştir' },
];

const LINE_SPACING_OPTIONS = ['1.0', '1.15', '2.0', '2.5', '3.0'];

const FONT_FAMILY_OPTIONS = [
  ...QUICK_FONT_FAMILIES,
  ...UYAP_FONT_FAMILIES.filter((font) => !QUICK_FONT_FAMILIES.includes(font)),
];

/**
 * Paragraf stilleri — js-udf-tools eşleşmesi: h1–h6 sırasıyla 24/20/16/14/12/10pt.
 * `hint` kullanıcıya stilin ne anlama geldiğini söyler.
 */
const BLOCK_TYPES = [
  {
    value: 'paragraph',
    label: 'Gövde (12pt)',
    hint: 'Normal metin — 12 punto, 1.5 satır aralığı.',
  },
  { value: 'h1', label: 'Başlık 1 (24pt)', hint: 'Belge ana başlığı — 24 punto, kalın.' },
  { value: 'h2', label: 'Başlık 2 (20pt)', hint: 'Üst düzey bölüm başlığı — 20 punto, kalın.' },
  { value: 'h3', label: 'Başlık 3 (16pt)', hint: 'Bölüm başlığı — 16 punto, kalın.' },
  { value: 'h4', label: 'Başlık 4 (14pt)', hint: 'Alt bölüm başlığı — 14 punto, kalın.' },
  { value: 'h5', label: 'Başlık 5 (12pt)', hint: 'Küçük başlık — 12 punto, kalın.' },
  { value: 'h6', label: 'Başlık 6 (10pt)', hint: 'En küçük başlık — 10 punto, kalın.' },
];

const BLOCK_HINTS: Record<string, string> = Object.fromEntries(
  BLOCK_TYPES.map((type) => [type.value, type.hint]),
);

/** Editör içinde serbestçe kullanılabilen (tarayıcıya kaçmayan) kombinasyonlar. */
const ALLOWED_SHORTCUTS = ['z', 'y', 'a', 'c', 'x', 'v'];

function sanitizeMargins(value: unknown): UdfEditorMargins {
  const clamp = (input: unknown, fallback: number): number => {
    const numeric = typeof input === 'number' ? input : Number(input);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(5, Math.max(0.5, numeric));
  };
  const record = (value ?? {}) as Partial<UdfEditorMargins>;
  return {
    top: clamp(record.top, DEFAULT_MARGINS.top),
    bottom: clamp(record.bottom, DEFAULT_MARGINS.bottom),
    left: clamp(record.left, DEFAULT_MARGINS.left),
    right: clamp(record.right, DEFAULT_MARGINS.right),
  };
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatSignatureTime(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  try {
    return date.toLocaleString('tr-TR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Europe/Istanbul',
    });
  } catch {
    return date.toISOString();
  }
}

function formatSignerLine(signer: UdfSignatureSigner): string {
  const parts: string[] = [`İmzalayan: ${signer.signerName ?? 'bilinmiyor'}`];
  const time = formatSignatureTime(signer.signingTime);
  if (time) parts.push(time);
  if (signer.qualified) parts.push('Nitelikli elektronik sertifika');
  return parts.join(' · ');
}

function formatSignatureBanner(signature: UdfSignatureView): string {
  const signers = signature.signers ?? [];
  if (signers.length > 1) {
    const entries = signers.map((signer) => {
      const name = signer.signerName ?? 'bilinmiyor';
      const time = formatSignatureTime(signer.signingTime);
      return time ? `${name} (${time})` : name;
    });
    return `İmzalayanlar (${signers.length}): ${entries.join(' | ')}`;
  }
  return formatSignerLine(signers[0] ?? signature);
}

/** Windows/macOS dosya adlarında güvenli olmayan karakterleri temizler. */
function safeFileName(value: string, extension: string): string {
  const base = value
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  return `${base || 'belge'}.${extension}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

/** Görselin doğal ölçüsünü en fazla `maxWidth` px'e indirir. */
function imageSize(dataUrl: string, maxWidth = 450) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const image = new window.Image();
    image.onload = () => {
      const ratio = image.naturalWidth > maxWidth ? maxWidth / image.naturalWidth : 1;
      resolve({
        width: Math.round(image.naturalWidth * ratio),
        height: Math.round(image.naturalHeight * ratio),
      });
    };
    image.onerror = () => resolve({ width: 0, height: 0 });
    image.src = dataUrl;
  });
}

/** `textStyle` mark'ından istenen özniteliğin değeri. */
function textStyleValue(
  marks: Array<{ type: { name: string }; attrs: Record<string, unknown> }>,
  attribute: string,
): string {
  const mark = marks.find((item) => item.type.name === 'textStyle');
  const value = mark?.attrs?.[attribute];
  return typeof value === 'string' ? value : '';
}

/**
 * Seçimdeki (veya imleçteki) `textStyle` öznitelik değerleri.
 * Birden fazla farklı değer → karışık (mixed).
 */
function selectionTextStyleValues(
  editor: { state: import('@tiptap/pm/state').EditorState },
  attribute: string,
): string[] {
  const { state } = editor;
  const { from, to, empty } = state.selection;
  const values = new Set<string>();
  if (empty) {
    const marks = state.storedMarks ?? state.doc.resolve(from).marks();
    values.add(textStyleValue(marks as never, attribute));
  } else {
    state.doc.nodesBetween(from, to, (node) => {
      if (!node.isText) return;
      values.add(textStyleValue(node.marks as never, attribute));
    });
  }
  return [...values];
}

/** Bir puntoyu UYAP'ın hazır listesinde komşu değere taşır (14 → 16). */
function neighborFontSize(size: number, direction: 1 | -1): number {
  if (direction > 0) {
    return FONT_SIZE_PT.find((value) => value > size) ?? FONT_SIZE_PT[FONT_SIZE_PT.length - 1];
  }
  const smaller = FONT_SIZE_PT.filter((value) => value < size);
  return smaller.length ? smaller[smaller.length - 1] : FONT_SIZE_PT[0];
}

/** Puntoyu seçimdeki her metin parçası için komşu hazır değere taşır. */
function stepFontSize(editor: import('@tiptap/react').Editor, direction: 1 | -1): void {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;

  if (empty) {
    const current =
      Number.parseFloat(
        textStyleValue((state.storedMarks ?? state.doc.resolve(from).marks()) as never, 'fontSize'),
      ) || 12;
    editor
      .chain()
      .focus()
      .setFontSize(`${neighborFontSize(current, direction)}pt`)
      .run();
    return;
  }

  const tr = state.tr;
  state.doc.nodesBetween(from, to, (node, position) => {
    if (!node.isText) return;
    const start = Math.max(from, position);
    const end = Math.min(to, position + node.nodeSize);
    if (start >= end) return;
    const mark = node.marks.find((item) => item.type.name === 'textStyle');
    const current = Number.parseFloat(String(mark?.attrs?.fontSize ?? '')) || 12;
    const attrs = {
      ...(mark?.attrs ?? {}),
      fontSize: `${neighborFontSize(current, direction)}pt`,
    };
    tr.removeMark(start, end, state.schema.marks.textStyle);
    tr.addMark(start, end, state.schema.marks.textStyle.create(attrs));
  });
  view.dispatch(tr);
  editor.chain().focus().run();
}

/**
 * "UYAP Editör" çekirdeği: Word benzeri WYSIWYG alan. Belge gerçek A4
 * sayfalardan oluşur; her sayfa kenar boşluklarını korur. HTML sunucuda
 * `.udf`/`.pdf`'e çevrilir ya da seçili davaya belge olarak kaydedilir
 * (SPEC §9.47).
 *
 * `embedded` modunda sayfa başlığı/meta alanları gizlenir; bölünmüş görünümde
 * (Doküman Oluştur, SPEC §9.52) sağ panel olarak kullanılır. İçerik dışarıdan
 * render edilip `initialHtml` ile verilir.
 */
export interface UyapEditorProps {
  /** Bölünmüş panel modu: başlık ve indirme düğmeleri gizlenir. */
  embedded?: boolean;
  /** Başlangıç gövde HTML'i (dosya verisiyle render edilmiş). */
  initialHtml?: string;
  /** Başlangıç belge adı (indirme dosya adı). */
  initialTitle?: string;
  /** Başlangıç belge türü (yalnız iç bilgi; kayıt uygulamada). */
  initialDocumentType?: string;
  /** Belgenin mevcut kenar boşlukları (cm); verilmezse editör varsayılanı. */
  initialMargins?: Partial<UdfEditorMargins> | null;
  /** Kirli (kaydedilmemiş değişiklik) durumu dışarı bildirilir. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Dış mesaj (yükleme hataları vb.). */
  externalMessage?: string | null;
  /** Başlıkta gösterilecek ad; `null` ise yalnız aksiyonlar gösterilir. */
  headerTitle?: string | null;
  /**
   * İçe aktarma tamamlandığında. SPEC §10.3: imzalı belgede `signature`
   * özeti de verilir (uygulama bilgi/uyarı çubuğunu bundan çizer).
   */
  onImported?: (document: {
    html: string;
    margins: UdfEditorMargins;
    signature?: UdfSignatureView;
  }) => void;
  /** Ortam bağlantıları (yalnız indirme). */
  port?: UdfEditorPort;
}

/**
 * UDF editörü: saf istemci bileşen.
 *
 * Şablon seçimi, dosya seçimi ve kaydetme gibi ürüne özgü akışlar **dışarıda**
 * kalır; kaydetmek için `ref.exportHtml()` + `ref.getMargins()` kullanılır.
 */
export const UyapEditor = forwardRef<UdfEditorHandle, UyapEditorProps>(function UyapEditor(
  {
    embedded = false,
    headerTitle,
    initialHtml,
    initialTitle,
    initialDocumentType,
    initialMargins,
    onDirtyChange,
    externalMessage,
    onImported,
    port,
  },
  ref,
) {
  const [title, setTitle] = useState(initialTitle ?? 'Belge');
  const [documentType, setDocumentType] = useState(initialDocumentType ?? 'Dilekçe');
  const [margins, setMargins] = useState<UdfEditorMargins>(() =>
    initialMargins ? sanitizeMargins(initialMargins) : { ...DEFAULT_MARGINS },
  );
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<UdfEditorFormat | null>(null);
  const [signing, setSigning] = useState(false);
  const [importedSignature, setImportedSignature] = useState<UdfSignatureView | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const [sizeDraft, setSizeDraft] = useState('12');
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const sizeMenuRef = useRef<HTMLDivElement>(null);
  const sizeSelectionRef = useRef<{ from: number; to: number } | null>(null);
  const [lastHighlight, setLastHighlight] = useState('#FFFF00');
  const [lastColor, setLastColor] = useState('#000000');
  const [previousColors, setPreviousColors] = useState<string[]>([]);
  const [showMarks, setShowMarks] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchReplacement, setSearchReplacement] = useState('');
  const [searchWholeWord, setSearchWholeWord] = useState(false);
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const painterRef = useRef<CapturedFormat | null>(null);
  const [painterActive, setPainterActive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState<'highlight' | 'color' | null>(null);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [paragraphOpen, setParagraphOpen] = useState(false);
  const [paragraphDraft, setParagraphDraft] = useState<ParagraphProperties>({
    ...EMPTY_PARAGRAPH_PROPERTIES,
  });
  const [paragraphAlign, setParagraphAlign] = useState('left');
  const imageRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const marginsRef = useRef(margins);
  /** İçe aktarılan dosyanın ham baytları (değişiklik yoksa imzaları korur). */
  const originalUdfRef = useRef<Uint8Array | null>(null);
  const originalMarginsRef = useRef<UdfEditorMargins | null>(null);
  const isPaginatingRef = useRef(false);
  const paginationFrameRef = useRef<number | null>(null);
  const paginationRef = useRef<
    | ((
        instance: import('@tiptap/react').Editor,
        sourceTransaction?: import('@tiptap/pm/state').Transaction | null,
      ) => void)
    | null
  >(null);
  const fit = useFitScale();

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        document: false,
        paragraph: false,
        heading: false,
        bulletList: false,
        orderedList: false,
        link: {
          openOnClick: true,
          autolink: true,
          linkOnPaste: true,
          HTMLAttributes: {
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
          },
        },
        trailingNode: false,
      }),
      EditorDocument,
      Page,
      TemplateParagraph,
      TemplateHeading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
      TextStyle,
      FontSize,
      FontFamily,
      Color,
      Highlight.configure({ multicolor: true }),
      Subscript,
      Superscript,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TemplateTable.configure({
        resizable: true,
        lastColumnResizable: false,
      }),
      TypedBulletList,
      TypedOrderedList,
      TemplateTableRow,
      TemplateTableCell,
      TemplateTableHeader,
      DocumentImage,
      DecorationSync,
      DocumentHeader,
      DocumentFooter,
      UdfTab,
    ],
    content: initialHtml ? templateToDocument(initialHtml) : EMPTY_DOCUMENT,
    // Yazarken kendiliğinden biçim oluşturma (markdown) kapalı: ne yazarsan o.
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: {
        class: 'uyap-editor-content',
        'aria-label': 'Belge içeriği',
        spellcheck: 'true',
      },
      handleKeyDown: (view, event) => {
        const key = event.key;
        const mod = event.ctrlKey || event.metaKey;

        // Tab: odak kaçmaz, belgeye sekme eklenir. Shift+Tab girintiyi azaltır.
        if (key === 'Tab' && !mod && !event.altKey) {
          event.preventDefault();
          if (!event.shiftKey) {
            // Ham `\t` metni yerine gerçek `udf-tab` atomu ekle: aksi hâlde
            // HTML boşlukları çökertiyor ve sekme metnin gerisine kayıyordu.
            const tabType = view.state.schema.nodes.udfTab;
            if (tabType) {
              view.dispatch(view.state.tr.replaceSelectionWith(tabType.create()));
            }
          }
          return true;
        }

        if (/^F\d{1,2}$/.test(key)) {
          event.preventDefault();
          return true;
        }

        if (mod && !event.altKey) {
          if (!ALLOWED_SHORTCUTS.includes(key.toLowerCase())) {
            event.preventDefault();
            event.stopPropagation();
            return true;
          }
          return false;
        }

        if (event.altKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
          event.preventDefault();
          return true;
        }

        return false;
      },
    },
    onUpdate: ({ editor: instance, transaction }) => {
      // Otomatik sayfalama kendi transaction'ını üretir; bu "kullanıcı
      // değişikliği" sayılmaz (kirli işaretlenmez).
      if (isPaginatingRef.current) return;
      setDirty(true);
      onDirtyChange?.(true);
      if (!transaction.docChanged) return;
      // Yazarken sayfa taşarsa içeriği otomatik olarak sonraki A4 sayfaya taşı.
      // Kaynak transaction geçirilir: sayfalama adımları aynı undo olayına
      // eklenir (Ctrl+Z sayfalamayı ayrı adım olarak geri almaz).
      paginationRef.current?.(instance, transaction);
    },
  });

  // Başlangıç içeriği sayfalara böl (render edilmiş şablon tek sayfaya sığmaz).
  // `paginationRef` kullanılır: ilk sayfalama da "kullanıcı değişikliği"
  // sayılmasın (kirli işaretlenmesin).
  useEffect(() => {
    if (!editor || !initialHtml) return;
    const frame = window.requestAnimationFrame(() => paginationRef.current?.(editor));
    return () => window.cancelAnimationFrame(frame);
    // Yalnız ilk yüklemede: sonraki düzenlemeler sayfalamayı tetikler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Sayfada değişiklik varken yenileme/kapatma onaya sunulur.
  useEffect(() => {
    marginsRef.current = margins;
  }, [margins]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Otomatik sayfalama: her belge değişikliğinde (rAF ile) taşan blokları taşı.
  paginationRef.current = (instance, sourceTransaction = null) => {
    if (paginationFrameRef.current !== null) {
      cancelAnimationFrame(paginationFrameRef.current);
    }
    paginationFrameRef.current = requestAnimationFrame(() => {
      paginationFrameRef.current = null;
      if (isPaginatingRef.current) return;
      isPaginatingRef.current = true;
      try {
        paginatePages(instance, marginsRef.current, sourceTransaction);
      } finally {
        // Kendi dispatch'imizin onUpdate'i yeniden sayfalamayı tetiklemesin.
        requestAnimationFrame(() => {
          isPaginatingRef.current = false;
        });
      }
    });
  };

  // UDF tab durakları: her güncellemeden sonra sekme genişliklerini ölç.
  useEffect(() => {
    if (!editor) return;
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        expandUdfTabStops(editor.view.dom);
      });
    };
    run();
    editor.on('update', run);
    return () => {
      cancelAnimationFrame(frame);
      editor.off('update', run);
    };
  }, [editor]);

  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      const page = instance ? currentPage(instance) : null;
      const families = instance ? selectionTextStyleValues(instance, 'fontFamily') : [];
      const sizes = instance ? selectionTextStyleValues(instance, 'fontSize') : [];
      return {
        bold: instance?.isActive('bold') ?? false,
        italic: instance?.isActive('italic') ?? false,
        underline: instance?.isActive('underline') ?? false,
        strike: instance?.isActive('strike') ?? false,
        subscript: instance?.isActive('subscript') ?? false,
        superscript: instance?.isActive('superscript') ?? false,
        highlight: instance?.isActive('highlight') ?? false,
        link: instance?.isActive('link') ?? false,
        color: (instance?.getAttributes('textStyle').color as string) ?? '',
        blockType: instance?.isActive('heading', { level: 1 })
          ? 'h1'
          : instance?.isActive('heading', { level: 2 })
            ? 'h2'
            : instance?.isActive('heading', { level: 3 })
              ? 'h3'
              : instance?.isActive('heading', { level: 4 })
                ? 'h4'
                : instance?.isActive('heading', { level: 5 })
                  ? 'h5'
                  : instance?.isActive('heading', { level: 6 })
                    ? 'h6'
                    : 'paragraph',
        bulletList: instance?.isActive('bulletList') ?? false,
        orderedList: instance?.isActive('orderedList') ?? false,
        alignLeft: instance?.isActive({ textAlign: 'left' }) ?? false,
        alignCenter: instance?.isActive({ textAlign: 'center' }) ?? false,
        alignRight: instance?.isActive({ textAlign: 'right' }) ?? false,
        alignJustify: instance?.isActive({ textAlign: 'justify' }) ?? false,
        canUndo: instance?.can().undo() ?? false,
        canRedo: instance?.can().redo() ?? false,
        fontFamily: families.length === 1 ? families[0] : '',
        fontFamilyMixed: families.length > 1,
        fontSize: sizes.length === 1 ? sizes[0] : '',
        fontSizeMixed: sizes.length > 1,
        table: instance?.isActive('table') ?? false,
        bulletType: (instance?.getAttributes('bulletList').bulletType as string) ?? '',
        numberType: (instance?.getAttributes('orderedList').numberType as string) ?? '',
        orderedStart: (instance?.getAttributes('orderedList').start as number) ?? 1,
        hasHeader: page?.node.firstChild?.type.name === 'documentHeader',
        hasFooter: page?.node.lastChild?.type.name === 'documentFooter',
      };
    },
  });

  // Punto alanı imleçteki/ seçimdeki gerçek değeri gösterir (karışık → boş).
  useEffect(() => {
    setSizeDraft(
      state?.fontSizeMixed ? '' : String(state?.fontSize || DEFAULT_FONT_SIZE).replace('pt', ''),
    );
  }, [state?.fontSize, state?.fontSizeMixed]);

  useEffect(() => {
    if (!sizeMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!sizeMenuRef.current?.contains(event.target as Node)) {
        setSizeMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSizeMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sizeMenuOpen]);

  /**
   * Tablo sütun sürükleme ölçek düzeltmesi (responsive editör §2.3).
   *
   * ProseMirror columnResizing `clientX` farkını layout px sanır; `transform:
   * scale()` altında görsel fark = layout farkı × scale olur. Yakalama
   * fazında `clientX`'i `startX + (clientX - startX) / scale` olarak
   * düzeltiriz → sürükleme miktarı ölçekten bağımsız aynı layout cm/pt sonucunu
   * verir (scale=1'de davranış aynen korunur).
   */
  useEffect(() => {
    if (!editor || fit.scale >= 1) return;
    const scale = fit.scale;
    const onMouseMove = (event: MouseEvent) => {
      const pluginState = columnResizingPluginKey.getState(editor.state) as
        { dragging?: { startX: number } | null } | undefined;
      const dragging = pluginState?.dragging;
      if (!dragging) return;
      const adjusted = dragging.startX + (event.clientX - dragging.startX) / scale;
      if (Number.isFinite(adjusted) && adjusted !== event.clientX) {
        Object.defineProperty(event, 'clientX', {
          value: adjusted,
          configurable: true,
        });
      }
    };
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', onMouseMove, true);
    return () => {
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', onMouseMove, true);
    };
  }, [editor, fit.scale]);

  // Dışa aktarma/dışa verme yardımcıları (kaydetme uygulamada).
  const exportHtml = () => (editor ? pagesToExportHtml(editor.getHTML(), 'udf') : '');

  useImperativeHandle(
    ref,
    () => ({
      exportHtml,
      getMargins: () => marginsRef.current,
      insertText: (text: string) => {
        editor?.chain().focus().insertContent(text).run();
      },
      getHtml: () => editor?.getHTML() ?? '',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor],
  );

  const exportFormats = port?.exportFormats ?? ['pdf', 'docx'];
  const canExportPdf = exportFormats.includes('pdf');
  const canExportDocx = exportFormats.includes('docx') && Boolean(port?.exportDocument);

  const applyFontSize = (numeric: number) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    const saved = sizeSelectionRef.current;
    if (saved) chain.setTextSelection(saved);
    chain.setFontSize(`${numeric}pt`).run();
    sizeSelectionRef.current = null;
    setSizeDraft(String(numeric));
  };

  const commitSize = () => {
    if (!editor) return;
    const numeric = Number.parseFloat(sizeDraft.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 6 || numeric > 72) {
      setSizeDraft(String(state?.fontSize || DEFAULT_FONT_SIZE).replace('pt', ''));
      return;
    }
    applyFontSize(numeric);
  };

  const run = async (kind: UdfEditorFormat) => {
    if (!editor) return;
    const exportDocument = port?.exportDocument;
    if (kind === 'docx' && !exportDocument) return;
    const html = pagesToExportHtml(editor.getHTML(), kind);
    setBusy(kind);
    setMessage(null);
    try {
      let blob: Blob | null = null;
      let notice = '';
      if (kind === 'udf') {
        // Hiç değişiklik yoksa içe aktarılan orijinal baytlar (imzalıysa
        // `sign.sgn` dahil) aynen indirilir; düzenleme/kenar boşluğu değişikliği
        // imzayı geçersiz kılar → yeniden üretilir (imzasız).
        const original = preservedUdfBytes({
          dirty,
          original: originalUdfRef.current,
          margins,
          originalMargins: originalMarginsRef.current,
        });
        const bytes = original ?? (await exportUdfBytes(html, margins));
        if (!original) notice = missingImagesNotice(html);
        blob = new Blob([Uint8Array.from(bytes)], {
          type: 'application/udf',
        });
      } else if (kind === 'pdf') {
        if (port?.printPdf) {
          await port.printPdf({ html, format: 'pdf', title, margins });
        } else {
          await printDocument(html, margins);
        }
      } else {
        if (!exportDocument) return;
        blob = await exportDocument({ html, format: kind, title, margins });
      }
      if (blob) downloadBlob(blob, safeFileName(title, kind));
      setMessage(
        kind === 'pdf'
          ? 'PDF yazdırma penceresi açıldı.'
          : `${kind.toUpperCase()} indirildi.${notice}`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Belge indirilemedi.');
    } finally {
      setBusy(null);
    }
  };

  const signAndDownload = async () => {
    if (!editor || !port?.signDocument) return;
    const html = pagesToExportHtml(editor.getHTML(), 'udf');
    setSigning(true);
    setMessage(null);
    try {
      // Değişiklik yoksa orijinal baytlar taban alınır: `content.xml` ve
      // önceki `sign.sgn` imzaları korunur; `signUdfDocument` yeni imzayı
      // eskilerin üzerine yazmak yerine ekler (eş-imza). İçerik değiştiyse
      // eski imzalar geçersizdir → belge yeniden üretilir.
      const original = preservedUdfBytes({
        dirty,
        original: originalUdfRef.current,
        margins,
        originalMargins: originalMarginsRef.current,
      });
      const udf = original ?? Uint8Array.from(await exportUdfBytes(html, margins));
      const { signSgn } = await port.signDocument({ udf });
      const signed = await attachUdfSignature(udf, Uint8Array.from(signSgn));
      if (original) {
        // İmza eklemek "değişiklik" değildir: yeni imzalı baytlar sonraki
        // indirme/imza turlarının tabanı olur; dirty işaretlenmez.
        originalUdfRef.current = signed;
        originalMarginsRef.current = margins;
        try {
          const refreshed = await importUdfDocument(signed);
          if (refreshed.signature) setImportedSignature(refreshed.signature);
        } catch {
          /* özet güncellenemezse indirme etkilenmez */
        }
      }
      const blob = new Blob([Uint8Array.from(signed)], {
        type: 'application/udf',
      });
      const fileName = safeFileName(title, 'udf').replace(/\.udf$/i, '-imzali.udf');
      downloadBlob(blob, fileName);
      setMessage(`İmzalı UDF indirildi.${original ? '' : missingImagesNotice(html)}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Belge imzalanamadı.');
    } finally {
      setSigning(false);
    }
  };

  /** "Yeni belge": içerik + meta + sayfa yapısı sıfırlanır (boş A4 sayfa). */
  const newDocument = () => {
    if (!editor) return;
    if (dirty) {
      setConfirmNew(true);
      return;
    }
    resetDocument();
  };

  /** "Yeni belge" onaylandı: içerik + meta + sayfa yapısı sıfırlanır. */
  const resetDocument = () => {
    if (!editor) return;
    editor.commands.setContent(EMPTY_DOCUMENT, { emitUpdate: false });
    setTitle('Belge');
    setDocumentType('Dilekçe');
    setMargins({ ...DEFAULT_MARGINS });
    originalUdfRef.current = null;
    originalMarginsRef.current = null;
    setDirty(false);
    setImportedSignature(null);
    onDirtyChange?.(false);
    setMessage(null);
  };

  /** `.udf` dosyasını yükler (kirliyse onay alınır). */
  const applyImport = async (file: File) => {
    if (!editor) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const imported = await importUdfDocument(bytes);
      const nextMargins = sanitizeMargins(imported.margins);
      editor.commands.setContent(templateToDocument(prepareTabText(imported.html)), {
        emitUpdate: false,
      });
      setMargins(nextMargins);
      marginsRef.current = nextMargins;
      originalUdfRef.current = bytes;
      originalMarginsRef.current = nextMargins;
      const name = file.name.replace(/\.udf$/i, '');
      setTitle(name || 'Belge');
      setDocumentType(name || 'Belge');
      setDirty(false);
      setImportedSignature(imported.signature ?? null);
      onDirtyChange?.(false);
      setMessage(`İçe aktarıldı: ${file.name}`);
      onImported?.({
        html: imported.html,
        margins: nextMargins,
        ...(imported.signature ? { signature: imported.signature } : {}),
      });
      window.requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        // Sayfalama kendi transaction'larını üretir; "kullanıcı değişikliği"
        // sayılmamalı (dirty olursa orijinal imzalı baytlar korunamaz).
        isPaginatingRef.current = true;
        try {
          paginatePages(editor, nextMargins);
        } finally {
          window.requestAnimationFrame(() => {
            isPaginatingRef.current = false;
          });
        }
        expandUdfTabStops(editor.view.dom);
      });
    } catch {
      setMessage('Geçerli bir UDF dosyası değil.');
    }
  };

  const chooseImport = (file: File) => {
    if (dirty) {
      setPendingImport(file);
      return;
    }
    void applyImport(file);
  };

  const changeBlockType = (value: string) => {
    if (!editor) return;
    if (value === 'paragraph') {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number(value.replace('h', '')) as 1 | 2 | 3 | 4 | 5 | 6;
    editor.chain().focus().toggleHeading({ level }).run();
  };

  const pickImage = () => imageRef.current?.click();

  const insertImage = async (file: File) => {
    if (!editor) return;
    if (file.size > 5 * 1024 * 1024) {
      setMessage('Görsel 5 MB sınırını aşıyor.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const size = await imageSize(dataUrl);
      editor
        .chain()
        .focus()
        .setImage({
          src: dataUrl,
          alt: file.name,
          title: file.name,
          ...(size.width ? { width: size.width, height: size.height } : {}),
        })
        .run();
    } catch {
      setMessage('Görsel eklenemedi.');
    }
  };

  const insertHeader = () => {
    if (!editor) return;
    const page = currentPage(editor);
    if (!page) return;
    if (page.node.firstChild?.type.name === 'documentHeader') {
      removePageNode(editor, page, 'documentHeader');
      return;
    }
    editor
      .chain()
      .focus()
      .insertContentAt(page.pos + 1, {
        type: 'documentHeader',
        content: [{ type: 'paragraph' }],
      })
      .run();
  };

  const insertFooter = () => {
    if (!editor) return;
    const page = currentPage(editor);
    if (!page) return;
    if (page.node.lastChild?.type.name === 'documentFooter') {
      removePageNode(editor, page, 'documentFooter');
      return;
    }
    editor
      .chain()
      .focus()
      .insertContentAt(page.pos + page.node.nodeSize - 1, {
        type: 'documentFooter',
        content: [{ type: 'paragraph' }],
      })
      .run();
  };

  /**
   * "Yeni sayfa": imleç gövdedeyse sayfayı ikiye böler (kalan içerik yeni A4
   * sayfaya geçer); imleç üst/altbilgideyse mevcut sayfanın **ardına** boş bir
   * A4 sayfa ekler. Her iki durumda üstbilgi/altbilgi kopyalanır.
   */
  const newPage = () => {
    if (!editor) return;
    const page = currentPage(editor);
    if (!page) return;

    const headerJSON =
      page.node.firstChild?.type.name === 'documentHeader' ? page.node.firstChild.toJSON() : null;
    const footerJSON =
      page.node.lastChild?.type.name === 'documentFooter' ? page.node.lastChild.toJSON() : null;

    if (cursorInPageChrome(editor)) {
      // Yeni sayfayı ham transaction ile ekle: `insertContentAt` mevcut açık
      // düğüme yapıştırıp üstbilgiyi yanlış sayfaya taşıyabiliyor.
      const pageNode = editor.schema.nodeFromJSON({
        type: 'page',
        attrs: { manualBreak: true },
        content: [
          ...(headerJSON ? [headerJSON] : []),
          { type: 'paragraph' },
          ...(footerJSON ? [footerJSON] : []),
        ],
      });
      editor.view.dispatch(editor.state.tr.insert(page.pos + page.node.nodeSize, pageNode));
      setDirty(true);
      return;
    }

    // Bölmeden sonra yeni sayfa, mevcut sayfanın hemen ardındaki sayfadır.
    let pageIndex = 0;
    let seen = 0;
    editor.state.doc.forEach((node, offset) => {
      if (offset === page.pos) pageIndex = seen;
      seen += 1;
    });

    const { state: current, view } = editor;
    const splitAt = current.selection.from;
    let tr = current.tr.split(splitAt, 2);
    const splitNext = pageAtIndex(tr.doc, pageIndex + 1);
    if (!splitNext) {
      view.dispatch(tr);
      return;
    }
    // Elle bölünen yeni sayfa: yukarı reflow bu sınırı kaldırmasın.
    tr = tr.setNodeMarkup(splitNext.pos, undefined, {
      ...splitNext.node.attrs,
      manualBreak: true,
    });

    // Bölme sonrası her iki sayfada da üstbilgi/altbilgi bulunmalı. Bölme
    // altbilgiyi yeni sayfaya taşıdığı için kaynak sayfaya geri eklenir;
    // kopyalama yalnız eksikse yapılır (mükerrer üstbilgi/altbilgi olmaz).
    const ensureChrome = (index: number) => {
      let entry = pageAtIndex(tr.doc, index);
      if (!entry) return;
      if (footerJSON && entry.node.lastChild?.type.name !== 'documentFooter') {
        tr = tr.insert(entry.pos + entry.node.nodeSize - 1, editor.schema.nodeFromJSON(footerJSON));
      }
      entry = pageAtIndex(tr.doc, index);
      if (entry && headerJSON && entry.node.firstChild?.type.name !== 'documentHeader') {
        tr = tr.insert(entry.pos + 1, editor.schema.nodeFromJSON(headerJSON));
      }
    };
    ensureChrome(pageIndex);
    ensureChrome(pageIndex + 1);

    view.dispatch(tr);
    setDirty(true);
  };

  const currentParagraphAttrs = () => {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const node = $from.node(depth);
      if (['paragraph', 'heading'].includes(node.type.name)) {
        return {
          style: String(node.attrs.style ?? ''),
          tabStops: (node.attrs.tabStops as string | null | undefined) ?? null,
        };
      }
    }
    return { style: '', tabStops: null };
  };

  const currentParagraphStyle = () => currentParagraphAttrs().style;

  const [rulerStops, setRulerStops] = useState<number[]>([]);
  const [rulerIndents, setRulerIndents] = useState<RulerIndents>({
    firstLineCm: 0,
    leftCm: 0,
    rightCm: 0,
  });

  // Cetvel, seçili paragraf(lar)ın duraklarını ve girintilerini gösterir
  // (çapa paragraf); paragraf değişince ve geri alınca güncellenir.
  useEffect(() => {
    if (!editor) return;
    const sync = () => {
      const { style, tabStops } = currentParagraphAttrs();
      setRulerStops(tabStopsToCm(tabStops));
      const props = readParagraphProperties(style, tabStops);
      setRulerIndents({
        firstLineCm: (props.hanging ? -1 : 1) * props.firstLineIndentCm,
        leftCm: props.leftIndentCm,
        rightCm: props.rightIndentCm,
      });
    };
    sync();
    editor.on('selectionUpdate', sync);
    editor.on('update', sync);
    return () => {
      editor.off('selectionUpdate', sync);
      editor.off('update', sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  /** Cetvel değişikliği seçimdeki tüm paragraflara uygulanır. */
  const applyRulerStops = (next: number[]) => {
    applyParagraphStyle(editor, {
      'tab-stops': next.length > 0 ? tabStopsCssValue(next) : null,
    });
    setRulerStops(next);
    window.requestAnimationFrame(() => expandUdfTabStops(editor.view.dom));
  };

  /** Cetvel girinti işaretleri (ilk satır / sol / sağ) seçime uygulanır. */
  const applyRulerIndents = (next: RulerIndents) => {
    const patch: Record<string, string | null> = {
      'margin-left': next.leftCm > 0 ? `${cmToPt(next.leftCm)}pt` : null,
      'margin-right': next.rightCm > 0 ? `${cmToPt(next.rightCm)}pt` : null,
      'text-indent': next.firstLineCm !== 0 ? `${cmToPt(next.firstLineCm)}pt` : null,
    };
    applyParagraphStyle(editor, patch);
    setRulerIndents(next);
    window.requestAnimationFrame(() => expandUdfTabStops(editor.view.dom));
  };

  const openLinkDialog = () => {
    const existing = String(editor.getAttributes('link').href ?? '');
    setLinkUrl(existing);
    setLinkOpen(true);
  };

  const applyLink = () => {
    const raw = linkUrl.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const href = normalizeLinkHref(raw);
    if (!href) {
      setMessage('Geçerli bir bağlantı adresi girin (https://… veya mailto:…).');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLinkOpen(false);
    setMessage(null);
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkOpen(false);
  };

  const openParagraphProperties = () => {
    const { style, tabStops } = currentParagraphAttrs();
    setParagraphDraft(readParagraphProperties(style, tabStops));
    const active = ['left', 'center', 'right', 'justify'].find((value) =>
      editor.isActive({ textAlign: value }),
    );
    setParagraphAlign(active ?? 'left');
    setParagraphOpen(true);
  };

  const applyParagraphProperties = () => {
    // Önce hizalama: TextAlign kendi `style` değerini yazar; paragraf stili
    // sonra uygulanınca mevcut style ile birleşir.
    editor
      .chain()
      .focus()
      .setTextAlign(paragraphAlign as 'left' | 'center' | 'right' | 'justify')
      .run();
    applyParagraphStyle(editor, paragraphStylePatch(paragraphDraft));
    setParagraphOpen(false);
    setMessage('Paragraf özellikleri uygulandı.');
  };

  /** Çok düzeyli deseni mevcut (veya yeni) listeye uygular. */
  const applyListPattern = (label: string) => {
    const pattern = LIST_PATTERNS.find((item) => item.label === label);
    if (!pattern) return;
    const first = pattern.levels[0];
    if (!editor.isActive('bulletList') && !editor.isActive('orderedList')) {
      if (first.kind === 'bullet') {
        editor.chain().focus().toggleBulletList().run();
      } else {
        editor.chain().focus().toggleOrderedList().run();
      }
    }
    const { state, view } = editor;
    const tr = state.tr;
    let changed = false;

    const applyLevel = (node: import('@tiptap/pm/model').Node, pos: number, level: number) => {
      const spec: ListLevelType | undefined = pattern.levels[level - 1];
      if (!spec) return;
      if (spec.kind === 'bullet' && node.type.name === 'bulletList') {
        tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          bulletType: spec.type,
        });
        changed = true;
      }
      if (spec.kind === 'number' && node.type.name === 'orderedList') {
        tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          numberType: spec.type,
        });
        changed = true;
      }
    };

    // `startPos`: düğümün ilk çocuğunun doküman konumu (doc → 0, diğer → pos+1).
    const walk = (node: import('@tiptap/pm/model').Node, startPos: number, level: number) => {
      node.forEach((child, offset) => {
        const childPos = startPos + offset;
        const isList = child.type.name === 'bulletList' || child.type.name === 'orderedList';
        if (isList) {
          applyLevel(child, childPos, level + 1);
          walk(child, childPos + 1, level + 1);
        } else {
          walk(child, childPos + 1, level);
        }
      });
    };

    walk(state.doc, 0, 0);
    if (changed) view.dispatch(tr);
    editor.chain().focus().run();
    setMessage(`Liste deseni uygulandı: ${pattern.label}`);
  };

  const rememberColor = (color: string) =>
    setPreviousColors((current) =>
      [color, ...current.filter((item) => item !== color)].slice(0, 6),
    );

  const formatPainter = () => {
    if (!editor) return;
    if (painterActive && painterRef.current) {
      applyFormat(editor, painterRef.current);
      painterRef.current = null;
      setPainterActive(false);
      return;
    }
    painterRef.current = captureFormat(editor);
    setPainterActive(true);
    setMessage('Biçim kopyalandı; hedef metni seçip Biçim Kopyala’ya tekrar basın (Esc iptal).');
  };

  const findNext = (direction: 1 | -1) => {
    if (!editor) return;
    const matches = matchesFor(editor, searchQuery, {
      caseSensitive: searchCaseSensitive,
      wholeWord: searchWholeWord,
    });
    const target = selectMatch(editor, matches, direction);
    setMessage(
      target ? `${matches.indexOf(target) + 1} / ${matches.length}` : 'Eşleşme bulunamadı.',
    );
  };

  const replaceCurrent = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const match = { from, to };
    editor.chain().focus().insertContentAt(match, searchReplacement).run();
  };

  const replaceAll = () => {
    if (!editor) return;
    const matches = matchesFor(editor, searchQuery, {
      caseSensitive: searchCaseSensitive,
      wholeWord: searchWholeWord,
    });
    const count = replaceAllMatches(editor, matches, searchReplacement);
    setMessage(`${count} eşleşme değiştirildi.`);
  };

  const setBulletType = (value: string) => {
    if (!editor) return;
    if (state?.bulletList) {
      editor.chain().focus().updateAttributes('bulletList', { bulletType: value }).run();
    } else {
      editor
        .chain()
        .focus()
        .toggleBulletList()
        .updateAttributes('bulletList', { bulletType: value })
        .run();
    }
  };

  const setNumberType = (value: string) => {
    if (!editor) return;
    if (state?.orderedList) {
      editor.chain().focus().updateAttributes('orderedList', { numberType: value }).run();
    } else {
      editor
        .chain()
        .focus()
        .toggleOrderedList()
        .updateAttributes('orderedList', { numberType: value })
        .run();
    }
  };

  const setNumberStart = (value: number) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .updateAttributes('orderedList', { start: Math.max(1, value) })
      .run();
  };

  const changeListLevel = (direction: 1 | -1) => {
    if (!editor) return;
    if (direction > 0) editor.chain().focus().sinkListItem('listItem').run();
    else editor.chain().focus().liftListItem('listItem').run();
  };

  const setLineSpacing = (value: string) =>
    applyParagraphStyle(editor, {
      'line-height': value === '1.0' ? null : value,
    });

  const toolbarButton = (
    label: string,
    active: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    disabled = false,
  ) => (
    <button
      type="button"
      className={active ? 'uyap-tool active' : 'uyap-tool'}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {icon}
    </button>
  );

  const colorControl = (
    kind: 'highlight' | 'color',
    last: string,
    apply: (color: string) => void,
    clear: () => void,
  ) => {
    const active = kind === 'highlight' ? Boolean(state?.highlight) : Boolean(state?.color);
    const swatch = (hex: string, key: string) => (
      <button
        key={key}
        type="button"
        role="menuitem"
        className="uyap-color-swatch"
        aria-label={hex}
        title={hex}
        style={{ background: hex }}
        onClick={() => {
          apply(hex);
          rememberColor(hex);
          setPaletteOpen(null);
        }}
      />
    );
    return (
      <div className="uyap-color-control">
        <button
          type="button"
          className={active ? 'uyap-tool active' : 'uyap-tool'}
          aria-label={kind === 'highlight' ? 'Vurgu rengi' : 'Yazı rengi'}
          aria-pressed={active}
          title={
            kind === 'highlight'
              ? 'Son kullanılan vurgu rengini uygula'
              : 'Son kullanılan yazı rengini uygula'
          }
          onClick={() => {
            apply(last);
            rememberColor(last);
          }}
        >
          {kind === 'highlight' ? <Highlighter size={16} /> : <Baseline size={16} />}
          <span className="uyap-color-chip" style={{ background: last }} />
        </button>
        <button
          type="button"
          className="uyap-tool uyap-color-arrow"
          aria-label={kind === 'highlight' ? 'Vurgu renkleri' : 'Yazı renkleri'}
          aria-expanded={paletteOpen === kind}
          title="Renk paletini aç"
          onClick={() => setPaletteOpen((current) => (current === kind ? null : kind))}
        >
          <ChevronDown size={13} />
        </button>
        {paletteOpen === kind && (
          <div
            className="uyap-color-menu"
            role="menu"
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="uyap-color-grid">
              {paletteRows().map((row, rowIndex) =>
                row.map((color, columnIndex) =>
                  swatch(color.hex, `${rowIndex}-${columnIndex}-${color.hex}`),
                ),
              )}
            </div>
            <div className="uyap-color-grid">
              {MAIN_COLORS.map((color) => swatch(color.hex, color.hex))}
            </div>
            {previousColors.length > 0 && (
              <div className="uyap-color-previous">
                <span>Önceki renkler</span>
                <div className="uyap-color-grid">
                  {previousColors.map((color) => swatch(color, `prev-${color}`))}
                </div>
              </div>
            )}
            <label className="uyap-color-custom">
              Tüm renkler
              <input
                type="color"
                aria-label="Tüm renkler"
                value={last}
                onChange={(event) => {
                  apply(event.target.value);
                  rememberColor(event.target.value);
                }}
              />
            </label>
            <button
              type="button"
              role="menuitem"
              className="uyap-color-clear"
              onClick={() => {
                clear();
                setPaletteOpen(null);
              }}
            >
              {kind === 'highlight' ? 'Renk Yok (vurguyu kaldır)' : 'Otomatik'}
            </button>
          </div>
        )}
      </div>
    );
  };

  if (!editor) {
    return <p className="muted">Editör yükleniyor…</p>;
  }

  const marginsChanged =
    originalMarginsRef.current !== null && !marginsEqual(margins, originalMarginsRef.current);

  return (
    <>
      {!embedded && (
        <div className={headerTitle === null ? 'udf-actions-bar' : 'udf-page-header'}>
          {headerTitle !== null && (
            <h1 className="udf-page-title">{headerTitle ?? 'UDF Editör'}</h1>
          )}
          <div className="uyap-actions">
            <Button variant="secondary" onClick={newDocument}>
              <FilePlus2 size={16} aria-hidden="true" /> Yeni belge
            </Button>
            <Button variant="secondary" onClick={() => importRef.current?.click()}>
              <Upload size={16} aria-hidden="true" /> UDF İçe Aktar
            </Button>
            <input
              ref={importRef}
              type="file"
              accept=".udf,application/udf"
              hidden
              aria-label="UDF dosyası seç"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) chooseImport(file);
                event.target.value = '';
              }}
            />
            {canExportPdf && (
              <Button variant="secondary" disabled={busy !== null} onClick={() => void run('pdf')}>
                <Printer size={16} aria-hidden="true" />
                {busy === 'pdf' ? 'Hazırlanıyor…' : 'PDF indir'}
              </Button>
            )}
            {canExportDocx && (
              <Button variant="secondary" disabled={busy !== null} onClick={() => void run('docx')}>
                <FileType size={16} aria-hidden="true" />
                {busy === 'docx' ? 'Hazırlanıyor…' : 'DOCX indir'}
              </Button>
            )}
            {Boolean(port?.signDocument) && (
              <Button
                variant="secondary"
                disabled={busy !== null || signing}
                onClick={() => void signAndDownload()}
              >
                <FileDown size={16} aria-hidden="true" />
                {signing ? 'İmzalanıyor…' : 'İmzala'}
              </Button>
            )}
            <Button
              className="save"
              disabled={busy !== null || signing}
              onClick={() => void run('udf')}
            >
              <FileDown size={16} aria-hidden="true" />
              {busy === 'udf' ? 'Hazırlanıyor…' : 'UDF indir'}
            </Button>
          </div>
        </div>
      )}

      {(externalMessage || message) && (
        <Card>
          {externalMessage && <p className="error">{externalMessage}</p>}
          {message && <p className="notice">{message}</p>}
        </Card>
      )}

      {importedSignature && (
        <div className="udf-signature-banner" role="status">
          <strong>E-imzalı belge</strong>
          <span> · {formatSignatureBanner(importedSignature)}</span>
        </div>
      )}
      {importedSignature && (dirty || marginsChanged) && (
        <div className="udf-signature-warning" role="alert">
          Düzenleme imzayı geçersiz kılar; dışa aktarılan belge imzasız olur.
        </div>
      )}

      <div className="uyap-editor" role="group" aria-label="Belge düzenleyici">
        <div className="uyap-ribbon" role="toolbar" aria-label="Giriş şeridi">
          <RibbonGroup label="Geçmiş" className="uyap-ribbon-history">
            <div className="uyap-ribbon-row">
              {toolbarButton(
                'Geri al',
                false,
                () => editor.chain().focus().undo().run(),
                <Undo2 size={16} />,
                !state?.canUndo,
              )}
              {toolbarButton(
                'Yinele',
                false,
                () => editor.chain().focus().redo().run(),
                <Redo2 size={16} />,
                !state?.canRedo,
              )}
            </div>
          </RibbonGroup>

          <RibbonGroup label="Pano" className="uyap-ribbon-pano">
            {toolbarButton(
              'Yapıştır',
              false,
              () =>
                void (async () => {
                  const result = await pasteClipboard(editor);
                  if (result === 'denied') {
                    setMessage('Panoya erişilemedi; Ctrl+V kullanın.');
                  }
                })(),
              <ClipboardPaste size={16} />,
            )}
            {toolbarButton(
              'Kes',
              false,
              () => void cutSelection(editor),
              <Scissors size={16} />,
              editor.state.selection.empty,
            )}
            {toolbarButton(
              'Kopyala',
              false,
              () => void copySelection(editor),
              <ClipboardCopy size={16} />,
              editor.state.selection.empty,
            )}
            {toolbarButton('Biçim Kopyala', painterActive, formatPainter, <Paintbrush size={16} />)}
          </RibbonGroup>

          <RibbonGroup label="Yazı" className="uyap-ribbon-font">
            <div className="uyap-ribbon-row">
              <select
                className="uyap-block-select"
                aria-label="Gövde / Stil"
                title={BLOCK_HINTS[state?.blockType ?? 'paragraph']}
                value={state?.blockType ?? 'paragraph'}
                onChange={(event) => changeBlockType(event.target.value)}
              >
                {BLOCK_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
              <FontPicker
                value={state?.fontFamily || DEFAULT_FONT_FAMILY}
                mixed={Boolean(state?.fontFamilyMixed)}
                options={FONT_FAMILY_OPTIONS}
                onChange={(font) => editor.chain().focus().setFontFamily(font).run()}
              />
            </div>
            <div className="uyap-ribbon-row">
              <div className="uyap-size-picker" ref={sizeMenuRef}>
                <button
                  type="button"
                  className="uyap-size-button"
                  aria-label="Punto (pt)"
                  aria-haspopup="listbox"
                  aria-expanded={sizeMenuOpen}
                  title="Punto — hazır değer seçin veya 6–72 arası yazın"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setSizeMenuOpen((current) => !current)}
                >
                  <span>{state?.fontSizeMixed ? 'Karışık' : sizeDraft || '12'}</span>
                  <ChevronDown size={12} aria-hidden="true" />
                </button>
                {sizeMenuOpen && (
                  <div
                    className="uyap-size-popover"
                    role="listbox"
                    aria-label="Punto boyutları"
                    onMouseDown={(event) => {
                      if (!(event.target as HTMLElement).closest('.uyap-size-custom-input')) {
                        event.preventDefault();
                      }
                    }}
                  >
                    <div className="uyap-size-grid">
                      {FONT_SIZE_PT.map((size) => {
                        const active =
                          !state?.fontSizeMixed &&
                          Number.parseFloat(String(state?.fontSize || DEFAULT_FONT_SIZE)) === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={active ? 'uyap-size-option active' : 'uyap-size-option'}
                            onClick={() => {
                              applyFontSize(size);
                              setSizeMenuOpen(false);
                            }}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                    <div className="uyap-size-custom">
                      <input
                        className="uyap-size-input uyap-size-custom-input"
                        aria-label="Özel punto (6–72)"
                        inputMode="decimal"
                        value={sizeDraft}
                        placeholder={state?.fontSizeMixed ? 'Karışık' : ''}
                        onMouseDown={() => {
                          if (editor) {
                            sizeSelectionRef.current = {
                              from: editor.state.selection.from,
                              to: editor.state.selection.to,
                            };
                          }
                        }}
                        onChange={(event) => setSizeDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            commitSize();
                            setSizeMenuOpen(false);
                          }
                        }}
                      />
                      <span className="muted small">pt · Enter</span>
                    </div>
                  </div>
                )}
              </div>
              {toolbarButton(
                'Puntoyu küçült',
                false,
                () => stepFontSize(editor, -1),
                <AArrowDown size={16} />,
              )}
              {toolbarButton(
                'Puntoyu büyüt',
                false,
                () => stepFontSize(editor, 1),
                <AArrowUp size={16} />,
              )}
              {toolbarButton(
                'Kalın',
                Boolean(state?.bold),
                () => editor.chain().focus().toggleBold().run(),
                <Bold size={16} />,
              )}
              {toolbarButton(
                'İtalik',
                Boolean(state?.italic),
                () => editor.chain().focus().toggleItalic().run(),
                <Italic size={16} />,
              )}
              {toolbarButton(
                'Altı çizili',
                Boolean(state?.underline),
                () => editor.chain().focus().toggleUnderline().run(),
                <UnderlineIcon size={16} />,
              )}
              {toolbarButton(
                'Üstü çizili',
                Boolean(state?.strike),
                () => editor.chain().focus().toggleStrike().run(),
                <Strikethrough size={16} />,
              )}
              {toolbarButton(
                'Alt simge',
                Boolean(state?.subscript),
                () => {
                  const chain = editor.chain().focus();
                  if (state?.superscript) chain.unsetSuperscript();
                  chain.toggleSubscript().run();
                },
                <SubscriptIcon size={16} />,
              )}
              {toolbarButton(
                'Üst simge',
                Boolean(state?.superscript),
                () => {
                  const chain = editor.chain().focus();
                  if (state?.subscript) chain.unsetSubscript();
                  chain.toggleSuperscript().run();
                },
                <SuperscriptIcon size={16} />,
              )}
              {toolbarButton(
                'Biçimi temizle',
                false,
                () => editor.chain().focus().unsetAllMarks().run(),
                <RemoveFormatting size={16} />,
              )}
              {colorControl(
                'highlight',
                lastHighlight,
                (color) => {
                  setLastHighlight(color);
                  editor.chain().focus().setHighlight({ color }).run();
                },
                () => editor.chain().focus().unsetHighlight().run(),
              )}
              {colorControl(
                'color',
                lastColor,
                (color) => {
                  setLastColor(color);
                  editor.chain().focus().setColor(color).run();
                },
                () => editor.chain().focus().unsetColor().run(),
              )}
              {toolbarButton(
                'Bağlantı ekle',
                Boolean(state?.link),
                openLinkDialog,
                <Link2 size={16} />,
              )}
              <select
                className="uyap-compact-select"
                aria-label="Harf dönüşümü"
                title="Harf dönüşümü"
                value=""
                onChange={(event) => {
                  const mode = event.target.value as TextCaseMode;
                  if (mode) applyTextCase(editor, mode);
                  event.target.value = '';
                }}
              >
                <option value="">Aa</option>
                {TEXT_CASE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </RibbonGroup>

          <RibbonGroup label="Paragraf" className="uyap-ribbon-paragraph">
            <div className="uyap-ribbon-row">
              <DropdownMenu
                label="Madde işareti"
                title="Madde işaretli liste"
                icon={<List size={16} />}
              >
                <MenuItem
                  active={Boolean(state?.bulletList)}
                  onSelect={() => editor.chain().focus().toggleBulletList().run()}
                >
                  Madde listesi {state?.bulletList ? '(kaldır)' : ''}
                </MenuItem>
                {BULLET_TYPES.map((type) => (
                  <MenuItem
                    key={type.value}
                    active={state?.bulletType === type.value}
                    onSelect={() => setBulletType(type.value)}
                  >
                    {type.label}
                  </MenuItem>
                ))}
              </DropdownMenu>

              <DropdownMenu
                label="Numaralandırma"
                title="Numaralı liste"
                icon={<ListOrdered size={16} />}
              >
                <MenuItem
                  active={Boolean(state?.orderedList)}
                  onSelect={() => editor.chain().focus().toggleOrderedList().run()}
                >
                  Numaralı liste {state?.orderedList ? '(kaldır)' : ''}
                </MenuItem>
                {NUMBER_TYPES.map((type) => (
                  <MenuItem
                    key={type.value}
                    active={state?.numberType === type.value}
                    onSelect={() => setNumberType(type.value)}
                  >
                    {type.label}
                  </MenuItem>
                ))}
                <label className="uyap-menu-field">
                  Başlangıç
                  <input
                    type="number"
                    min={1}
                    aria-label="Numaralandırma başlangıcı"
                    value={state?.orderedStart ?? 1}
                    onChange={(event) => setNumberStart(Number(event.target.value))}
                  />
                </label>
                <MenuItem onSelect={() => changeListLevel(1)}>Düzeyi artır</MenuItem>
                <MenuItem onSelect={() => changeListLevel(-1)}>Düzeyi azalt</MenuItem>
              </DropdownMenu>

              <DropdownMenu
                label="Çok düzeyli liste"
                title="Çok düzeyli liste deseni"
                icon={<ListTree size={16} />}
              >
                {LIST_PATTERNS.map((pattern) => (
                  <MenuItem key={pattern.label} onSelect={() => applyListPattern(pattern.label)}>
                    {pattern.label}
                  </MenuItem>
                ))}
              </DropdownMenu>

              {toolbarButton(
                'Girintiyi azalt',
                false,
                () => indentParagraph(editor, -1),
                <IndentDecrease size={16} />,
              )}
              {toolbarButton(
                'Girintiyi artır',
                false,
                () => indentParagraph(editor, 1),
                <IndentIncrease size={16} />,
              )}
            </div>
            <div className="uyap-ribbon-row">
              {toolbarButton(
                'Sola yasla',
                Boolean(state?.alignLeft),
                () => editor.chain().focus().setTextAlign('left').run(),
                <AlignLeft size={16} />,
              )}
              {toolbarButton(
                'Ortala',
                Boolean(state?.alignCenter),
                () => editor.chain().focus().setTextAlign('center').run(),
                <AlignCenter size={16} />,
              )}
              {toolbarButton(
                'Sağa yasla',
                Boolean(state?.alignRight),
                () => editor.chain().focus().setTextAlign('right').run(),
                <AlignRight size={16} />,
              )}
              {toolbarButton(
                'İki yana yasla',
                Boolean(state?.alignJustify),
                () => editor.chain().focus().setTextAlign('justify').run(),
                <AlignJustify size={16} />,
              )}
              <DropdownMenu
                label="Satır aralığı"
                title="Satır aralığı"
                icon={<ALargeSmall size={16} />}
              >
                {LINE_SPACING_OPTIONS.map((value) => (
                  <MenuItem key={value} onSelect={() => setLineSpacing(value)}>
                    {value}
                  </MenuItem>
                ))}
              </DropdownMenu>
              {toolbarButton(
                'Paragraf Özellikleri',
                paragraphOpen,
                openParagraphProperties,
                <Settings2 size={16} />,
              )}
              {toolbarButton(
                '¶ Göster/gizle',
                showMarks,
                () => setShowMarks((current) => !current),
                <Pilcrow size={16} />,
              )}
            </div>
          </RibbonGroup>

          <RibbonGroup label="Ekle" className="uyap-ribbon-insert">
            {toolbarButton('Resim ekle', false, pickImage, <ImagePlus size={16} />)}
            {toolbarButton(
              'Tablo ekle',
              false,
              () =>
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
              <Table2 size={16} />,
            )}
            {toolbarButton(
              'Sayfa kesmesi (yeni sayfa)',
              false,
              newPage,
              <SeparatorHorizontal size={16} />,
            )}
            {toolbarButton(
              state?.hasHeader ? 'Üstbilgiyi kaldır' : 'Üstbilgi ekle',
              Boolean(state?.hasHeader),
              insertHeader,
              <PanelTop size={16} />,
            )}
            {toolbarButton(
              state?.hasFooter ? 'Altbilgiyi kaldır' : 'Altbilgi ekle',
              Boolean(state?.hasFooter),
              insertFooter,
              <PanelBottom size={16} />,
            )}
            {toolbarButton(
              'Sayfa Yapısı',
              false,
              () => setPageSetupOpen(true),
              <Ruler size={16} />,
            )}
            {state?.table && (
              <>
                {toolbarButton(
                  'Satır ekle',
                  false,
                  () => editor.chain().focus().addRowAfter().run(),
                  <Rows3 size={16} />,
                )}
                {toolbarButton(
                  'Sütun ekle',
                  false,
                  () => editor.chain().focus().addColumnAfter().run(),
                  <Columns3 size={16} />,
                )}
                {toolbarButton(
                  'Satır sil',
                  false,
                  () => editor.chain().focus().deleteRow().run(),
                  <Minus size={16} />,
                )}
                {toolbarButton(
                  'Sütun sil',
                  false,
                  () => editor.chain().focus().deleteColumn().run(),
                  <Minus size={16} style={{ transform: 'rotate(90deg)' }} />,
                )}
                {toolbarButton(
                  'Tabloyu sil',
                  false,
                  () => editor.chain().focus().deleteTable().run(),
                  <Trash2 size={16} />,
                )}
              </>
            )}
          </RibbonGroup>

          <RibbonGroup label="Arama" className="uyap-ribbon-search">
            <DropdownMenu label="Bul" title="Bul / Değiştir" icon={<Search size={16} />}>
              <MenuItem onSelect={() => setSearchOpen(true)}>Bul</MenuItem>
              <MenuItem onSelect={() => setSearchOpen(true)}>Değiştir</MenuItem>
            </DropdownMenu>
          </RibbonGroup>
        </div>

        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          aria-label="Belgeye resim ekle"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void insertImage(file);
            event.target.value = '';
          }}
        />

        <div
          ref={fit.paperRef}
          className={fit.supported ? 'uyap-paper' : 'uyap-paper uyap-paper--no-fit'}
        >
          <div
            className="uyap-fit"
            style={
              fit.supported && fit.fitHeight !== null ? { height: `${fit.fitHeight}px` } : undefined
            }
          >
            <div
              ref={fit.canvasRef}
              className="uyap-canvas"
              style={{ '--uyap-fit-scale': String(fit.scale) } as CSSProperties}
            >
              <div className="uyap-ruler-shell">
                <EditorRuler
                  stopsCm={rulerStops}
                  onChange={applyRulerStops}
                  indents={rulerIndents}
                  onIndentsChange={applyRulerIndents}
                  margins={{ left: margins.left, right: margins.right }}
                  pageWidthCm={21}
                />
              </div>
              <div
                className={showMarks ? 'uyap-pages show-paragraph-marks' : 'uyap-pages'}
                style={
                  {
                    '--uyap-mt': `${margins.top}cm`,
                    '--uyap-mb': `${margins.bottom}cm`,
                    '--uyap-ml': `${margins.left}cm`,
                    '--uyap-mr': `${margins.right}cm`,
                  } as CSSProperties
                }
              >
                <EditorContent editor={editor} />
              </div>
            </div>
            {editor && <ImageSizeBox editor={editor} scale={fit.scale} />}
          </div>
        </div>
      </div>

      {linkOpen && (
        <WorkspaceDialog title="Bağlantı ekle" onClose={() => setLinkOpen(false)}>
          <Input
            label="Bağlantı adresi"
            placeholder="https://ornek.com"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
          />
          <p className="muted small">
            http(s), mailto veya alan adı yazın. UDF dosyası köprü taşımaz; link editörde ve
            doğrudan yazdırılan/PDF çıktıda tıklanabilir kalır.
          </p>
          <div className="document-actions">
            {state?.link && (
              <Button variant="secondary" onClick={removeLink}>
                Bağlantıyı kaldır
              </Button>
            )}
            <Button variant="ghost" onClick={() => setLinkOpen(false)}>
              Vazgeç
            </Button>
            <Button className="save" onClick={applyLink}>
              Uygula
            </Button>
          </div>
        </WorkspaceDialog>
      )}

      {searchOpen && (
        <WorkspaceDialog title="Ara ve değiştir" onClose={() => setSearchOpen(false)}>
          <div className="grid2">
            <Input
              label="Aranan"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <Input
              label="Yeni metin"
              value={searchReplacement}
              onChange={(event) => setSearchReplacement(event.target.value)}
            />
          </div>
          <div className="uyap-search-options">
            <label>
              <input
                type="checkbox"
                checked={searchCaseSensitive}
                onChange={(event) => setSearchCaseSensitive(event.target.checked)}
              />
              Büyük/küçük harf duyarlı
            </label>
            <label>
              <input
                type="checkbox"
                checked={searchWholeWord}
                onChange={(event) => setSearchWholeWord(event.target.checked)}
              />
              Tam sözcük
            </label>
          </div>
          <div className="document-actions">
            <Button variant="secondary" onClick={() => findNext(-1)}>
              Önceki
            </Button>
            <Button variant="secondary" onClick={() => findNext(1)}>
              Sonraki
            </Button>
            <Button variant="secondary" onClick={replaceCurrent}>
              Değiştir
            </Button>
            <Button className="save" onClick={replaceAll}>
              Hepsini değiştir
            </Button>
          </div>
          <div className="document-actions">
            <Button variant="ghost" onClick={() => setSearchOpen(false)}>
              Kapat
            </Button>
          </div>
        </WorkspaceDialog>
      )}

      {paragraphOpen && (
        <WorkspaceDialog title="Paragraf Özellikleri" onClose={() => setParagraphOpen(false)}>
          <div className="grid2">
            <Select
              label="Satır aralığı"
              value={paragraphDraft.lineSpacing}
              options={[
                { value: '1.0', label: '1.0 (tek)' },
                { value: '1.15', label: '1.15' },
                { value: '2.0', label: '2.0 (çift)' },
                { value: '2.5', label: '2.5' },
                { value: '3.0', label: '3.0' },
              ]}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  lineSpacing: event.target.value,
                }))
              }
            />
            <Select
              label="Hizalama"
              value={paragraphAlign}
              options={[
                { value: 'left', label: 'Sola yasla' },
                { value: 'center', label: 'Ortala' },
                { value: 'right', label: 'Sağa yasla' },
                { value: 'justify', label: 'İki yana yasla' },
              ]}
              onChange={(event) => setParagraphAlign(event.target.value)}
            />
            <Input
              label="Önce (cm)"
              type="number"
              min={0}
              step={0.1}
              value={paragraphDraft.spaceBeforeCm}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  spaceBeforeCm: Number(event.target.value) || 0,
                }))
              }
            />
            <Input
              label="Sonra (cm)"
              type="number"
              min={0}
              step={0.1}
              value={paragraphDraft.spaceAfterCm}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  spaceAfterCm: Number(event.target.value) || 0,
                }))
              }
            />
            <Input
              label="Sol girinti (cm)"
              type="number"
              min={0}
              step={0.1}
              value={paragraphDraft.leftIndentCm}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  leftIndentCm: Number(event.target.value) || 0,
                }))
              }
            />
            <Input
              label="Sağ girinti (cm)"
              type="number"
              min={0}
              step={0.1}
              value={paragraphDraft.rightIndentCm}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  rightIndentCm: Number(event.target.value) || 0,
                }))
              }
            />
            <Input
              label="İlk satır girintisi (cm)"
              type="number"
              min={0}
              step={0.1}
              value={paragraphDraft.firstLineIndentCm}
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  firstLineIndentCm: Number(event.target.value) || 0,
                }))
              }
            />
            <Input
              label="Sekme durakları (cm)"
              value={paragraphDraft.tabStopsCm}
              hint="Virgülle ayırın; ör. 2.5, 7.5"
              onChange={(event) =>
                setParagraphDraft((current) => ({
                  ...current,
                  tabStopsCm: event.target.value,
                }))
              }
            />
          </div>
          <label className="uyap-search-options">
            <span>
              <input
                type="checkbox"
                checked={paragraphDraft.hanging}
                onChange={(event) =>
                  setParagraphDraft((current) => ({
                    ...current,
                    hanging: event.target.checked,
                  }))
                }
              />
              Asılı girinti (ilk satır negatif)
            </span>
          </label>
          <p className="muted small">
            Önizleme: ilk satır girintisi {paragraphDraft.firstLineIndentCm} cm, sol{' '}
            {paragraphDraft.leftIndentCm} cm, satır aralığı {paragraphDraft.lineSpacing}.
          </p>
          <div className="document-actions">
            <Button variant="secondary" onClick={() => setParagraphOpen(false)}>
              Vazgeç
            </Button>
            <Button className="save" onClick={applyParagraphProperties}>
              Tamam
            </Button>
          </div>
        </WorkspaceDialog>
      )}

      {pageSetupOpen && (
        <WorkspaceDialog title="Sayfa Yapısı" onClose={() => setPageSetupOpen(false)}>
          <p className="muted small">
            A4 kâğıt; kenar boşlukları tüm sayfalara ve UDF/PDF çıktısına uygulanır.
          </p>
          <div className="grid2">
            {(
              [
                ['top', 'Üst (cm)'],
                ['bottom', 'Alt (cm)'],
                ['left', 'Sol (cm)'],
                ['right', 'Sağ (cm)'],
              ] as Array<[keyof UdfEditorMargins, string]>
            ).map(([key, label]) => (
              <Input
                key={key}
                label={label}
                type="number"
                min={0.5}
                max={5}
                step={0.1}
                value={margins[key]}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  setMargins((current) => sanitizeMargins({ ...current, [key]: value }));
                }}
              />
            ))}
          </div>
          <div className="document-actions">
            <Button variant="secondary" onClick={() => setMargins({ ...DEFAULT_MARGINS })}>
              Varsayılan
            </Button>
            <Button className="save" onClick={() => setPageSetupOpen(false)}>
              Tamam
            </Button>
          </div>
        </WorkspaceDialog>
      )}

      <ConfirmDialog
        open={confirmNew}
        title="Mevcut belge temizlensin mi?"
        message="Kaydedilmemiş değişiklikler kaybolacak. Yeni boş belge açılsın mı?"
        confirmLabel="Temizle"
        onClose={() => setConfirmNew(false)}
        onConfirm={() => {
          setConfirmNew(false);
          resetDocument();
        }}
      />

      <ConfirmDialog
        open={pendingImport !== null}
        title="UDF içe aktarılsın mı?"
        message="Mevcut belgede kaydedilmemiş değişiklikler var. İçe aktarma bu değişiklikleri siler."
        confirmLabel="İçe aktar"
        tone="primary"
        onClose={() => setPendingImport(null)}
        onConfirm={() => {
          const file = pendingImport;
          setPendingImport(null);
          if (file) void applyImport(file);
        }}
      />
    </>
  );
});

interface PagePosition {
  node: import('@tiptap/pm/model').Node;
  pos: number;
}

/** İmlecin bulunduğu A4 sayfa düğümü. */
function currentPage(editor: {
  state: import('@tiptap/pm/state').EditorState;
}): PagePosition | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === 'page') {
      return { node, pos: $from.before(depth) };
    }
  }
  return null;
}

/** İmleç sayfanın üstbilgi/altbilgi bölümünde mi? */
function cursorInPageChrome(editor: { state: import('@tiptap/pm/state').EditorState }): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === 'documentHeader' || name === 'documentFooter') return true;
    if (name === 'page') return false;
  }
  return false;
}

/**
 * Taşan bir paragraf/başlıkta sayfanın altına sığan son satırı bulur ve
 * bölme konumunu (ProseMirror belge konumu) döner.
 *
 * Tüm paragrafı sonraki sayfaya atmak yerine satır akışını korur. İlk satır
 * zaten taşıyorsa (bölme içeriğin başında kalıyorsa) `null` döner; bu durumda
 * blok bütün olarak taşınır. Boş/eşleşmeyen durumda da `null`.
 */
function findParagraphSplitPosition(
  editor: import('@tiptap/react').Editor,
  element: HTMLElement,
  nodeStart: number,
  nodeSize: number,
  limit: number,
): number | null {
  const tolerance = 1;
  const walker = lineContentWalker(element);
  const range = document.createRange();
  let node = walker.nextNode();
  while (node) {
    if (node instanceof HTMLImageElement) {
      if (node.getBoundingClientRect().bottom > limit + tolerance) {
        // Taşan resim bölünmez: paragraf resmin önünden ayrılır.
        const view = node.closest('[data-resize-container]') ?? node;
        const parent = view.parentNode as HTMLElement;
        const pos = editor.view.posAtDOM(parent, Array.from(parent.childNodes).indexOf(view as ChildNode));
        return pos > nodeStart + 1 && pos < nodeStart + nodeSize - 1 ? pos : null;
      }
      node = walker.nextNode();
      continue;
    }
    const current = node as Text;
    const text = current.data;
    if (text.length > 0) {
      range.setStart(current, text.length - 1);
      range.setEnd(current, text.length);
      if (range.getBoundingClientRect().bottom > limit + tolerance) {
        // İlk taşan satırın ilk karakterini ikili aramayla bul.
        let low = 0;
        let high = text.length - 1;
        while (low < high) {
          const mid = (low + high) >> 1;
          range.setStart(current, mid);
          range.setEnd(current, mid + 1);
          if (range.getBoundingClientRect().bottom > limit + tolerance) {
            high = mid;
          } else {
            low = mid + 1;
          }
        }
        const boundary = snapTextSplitIndex(text, low);
        const pos = editor.view.posAtDOM(current, boundary);
        const contentStart = nodeStart + 1;
        const contentEnd = nodeStart + nodeSize - 1;
        if (pos > contentStart && pos < contentEnd) return pos;
        return null;
      }
    }
    node = walker.nextNode();
  }
  return null;
}

/** Satır yerleşimini belirleyen içerik: metinler ve belge resimleri. */
function lineContentWalker(element: HTMLElement): TreeWalker {
  return document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    (node) =>
      node.nodeType === Node.TEXT_NODE ||
      (node instanceof HTMLImageElement && !node.classList.contains('ProseMirror-separator'))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_SKIP,
  );
}

/**
 * Paragraf/başlığın ilk satır yüksekliği (görsel px).
 *
 * CSS `line-height` (yoksa `font-size × 1.2`) ile ilk satırdaki metin ve
 * resimlerin ölçülen yüksekliğinin büyüğü; boş paragrafta stil değeri
 * kullanılır. Resim sayılmazsa sığmayan resimli paragraf iki sayfa arasında
 * gidip gelir.
 */
function measureFirstLineHeight(element: HTMLElement, scale: number): number {
  const style = getComputedStyle(element);
  const fontSize = parseFloat(style.fontSize) || 0;
  const cssLineHeight = parseFloat(style.lineHeight);
  const pitch =
    (Number.isFinite(cssLineHeight) && cssLineHeight > 0 ? cssLineHeight : fontSize * 1.2) * scale;
  const range = document.createRange();
  const walker = lineContentWalker(element);
  let line: { top: number; bottom: number } | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let rect: DOMRect;
    if (node instanceof HTMLImageElement) {
      rect = node.getBoundingClientRect();
    } else {
      if ((node as Text).data.length === 0) continue;
      range.setStart(node, 0);
      range.setEnd(node, 1);
      rect = range.getBoundingClientRect();
    }
    if (!line) {
      line = { top: rect.top, bottom: rect.bottom };
    } else if (rect.top < line.bottom - 1 && rect.bottom > line.top + 1) {
      line = { top: Math.min(line.top, rect.top), bottom: Math.max(line.bottom, rect.bottom) };
    } else {
      break;
    }
  }
  const measured = line ? line.bottom - line.top : 0;
  const height = Math.max(pitch, measured);
  if (height > 0) return height;
  const rectHeight = element.getBoundingClientRect().height;
  return rectHeight > 0 ? rectHeight : 16;
}

interface PageMeasurement {
  pageNode: import('@tiptap/pm/model').Node;
  pagePos: number;
  scale: number;
  contentTop: number;
  contentBottom: number;
  children: HTMLElement[];
  metrics: PaginationChild[];
  /** Üstbilgi/altbilgi hariç ilk gövde bloğu indeksi. */
  firstBody: number;
  /** Gövdenin bittiği (altbilgi veya çocuk sayısı) sınır. */
  endIndex: number;
}

/** Bir sayfanın görünür gövde ölçümünü (DOM + düğüm türleri) çıkarır. */
function measurePage(
  doc: import('@tiptap/pm/model').Node,
  pageElements: HTMLElement[],
  index: number,
): PageMeasurement | null {
  const element = pageElements[index];
  if (!element || index >= doc.childCount) return null;
  const pageNode = doc.child(index);
  const style = getComputedStyle(element);
  // Responsive ölçek: `getBoundingClientRect` görsel (ölçekli) px döner;
  // padding/border/min-height layout px olduğu için ölçekle normalize edilir.
  const pageRect = element.getBoundingClientRect();
  const scale = element.offsetWidth > 0 ? pageRect.width / element.offsetWidth : 1;
  const paddingTop = parseFloat(style.paddingTop) || 0;
  const paddingBottom = parseFloat(style.paddingBottom) || 0;
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const borderBottom = parseFloat(style.borderBottomWidth) || 0;
  const minHeight = parseFloat(style.minHeight) || 0;
  // Gerçek içerik kutusu: border/padding ve box-sizing hesaba katılır.
  // (Eski hesap 1px border + mm yuvarlaması kadar erken/geç bölüyordu.)
  const contentHeight =
    style.boxSizing === 'border-box'
      ? Math.max(0, minHeight - paddingTop - paddingBottom - borderTop - borderBottom)
      : minHeight;
  const contentTop = pageRect.top + (borderTop + paddingTop) * scale;
  const contentBottom = contentTop + contentHeight * scale;
  const children = Array.from(element.children) as HTMLElement[];
  // Çocuk düğüm türleri (documentHeader/documentFooter/gövde) DOM sırasıyla eşleşir.
  const metrics: PaginationChild[] = children.map((child, childIndex) => {
    const rect = child.getBoundingClientRect();
    // Flex sütununda alt margin de yer kaplar; ölçüme dahil edilmezse
    // sayfa A4 yüksekliğini birkaç px aşar veya geç taşar.
    const childStyle = getComputedStyle(child);
    const marginBottom = (parseFloat(childStyle.marginBottom) || 0) * scale;
    return {
      type: childIndex < pageNode.childCount ? pageNode.child(childIndex).type.name : '',
      top: rect.top,
      bottom: rect.bottom + marginBottom,
      height: rect.height + marginBottom,
    };
  });
  let pagePos = 0;
  for (let i = 0; i < index; i += 1) pagePos += doc.child(i).nodeSize;
  const firstBody = metrics.length > 0 && metrics[0].type === 'documentHeader' ? 1 : 0;
  const endIndex =
    metrics.length > 0 && metrics[metrics.length - 1].type === 'documentFooter'
      ? metrics.length - 1
      : metrics.length;
  return {
    pageNode,
    pagePos,
    scale,
    contentTop,
    contentBottom,
    children,
    metrics,
    firstBody,
    endIndex,
  };
}

/**
 * Uzun şablon içeriğini A4 sayfalara böler.
 *
 * Her sayfanın görünür içerik yüksekliği ölçülür; taşan bloklar bir sonraki
 * sayfaya taşınır. Taşan blok bir paragraf/başlık ise önce sığan satırlarda
 * bölünür (PDF akışıyla aynı davranış), yalnız sığmayan devam kısmı sonraki
 * sayfaya geçer. Üstbilgi/altbilgi ilk sayfadan diğerlerine kopyalanır.
 *
 * Taşma mevcut bir sonraki sayfa varsa onun gövde başına eklenir (yeni sayfa
 * açılmaz); yalnız son sayfadan taşan içerik için yeni A4 sayfası açılır.
 * Böylece üstten boşluk ekleme gibi tekrarlı düzenlemelerde satır başına yeni
 * sayfa oluşmaz; bölünen paragrafın devamı `continuation` işaretiyle
 * işaretlenir ve hedef sayfadaki aynı paragraf parçasıyla birleştirilir.
 */
function tagPaginationTransaction(
  tr: import('@tiptap/pm/state').Transaction,
  sourceTransaction: import('@tiptap/pm/state').Transaction | null,
): import('@tiptap/pm/state').Transaction {
  if (sourceTransaction) {
    // Kullanıcı işleminin transaction'ına "appendedTransaction" olarak bağlan:
    // sayfalama adımları ayrı undo adımı oluşturmaz; Ctrl+Z kullanıcı
    // değişikliğiyle birlikte sayfalamayı da geri alır, Ctrl+Y birlikte yeniler.
    tr.setMeta('appendedTransaction', sourceTransaction);
  } else {
    // İçe aktarma/ilk yükleme gibi kullanıcı işlemi olmayan sayfalama.
    tr.setMeta('addToHistory', false);
  }
  return tr;
}

function isImageSelected(editor: import('@tiptap/react').Editor): boolean {
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.node.type.name === 'image';
}

/** Seçim başka sayfaya taşınan bloktaysa yeni yerinde sürer; seçili resim seçili kalır. */
function restoreMovedSelection(
  editor: import('@tiptap/react').Editor,
  position: number | null,
  imageSelected: boolean,
): void {
  if (position === null || position < 0 || position > editor.state.doc.content.size) return;
  if (imageSelected && editor.state.doc.nodeAt(position)?.type.name === 'image') {
    editor.commands.setNodeSelection(position);
  } else {
    editor.commands.setTextSelection(position);
  }
  editor.commands.focus();
}

function paginatePages(
  editor: import('@tiptap/react').Editor,
  margins: UdfEditorMargins,
  sourceTransaction: import('@tiptap/pm/state').Transaction | null = null,
): void {
  // Taşma + yukarı reflow birlikte birkaç tur sürebilir (paragrafı çek,
  // fazlasını böl, devamı sonraki sayfada birleştir…).
  for (let guard = 0; guard < 400; guard += 1) {
    const doc = editor.state.doc;
    const pageElements = Array.from(
      editor.view.dom.querySelectorAll('.uyap-page'),
    ) as HTMLElement[];
    let changed = false;

    // 1) Aşağı akış: taşan blokları/satırları sonraki sayfaya taşı.
    for (let index = 0; index < doc.childCount && !changed; index += 1) {
      const measured = measurePage(doc, pageElements, index);
      if (!measured) continue;
      const { pageNode, pagePos, scale, contentBottom, children, metrics } = measured;
      const overflow = findPaginationOverflow(metrics, contentBottom);
      if (!overflow) continue;
      const { overflowIndex: splitIndex, firstBody, endIndex, limit } = overflow;
      if (splitIndex >= pageNode.childCount) continue;

      let childOffset = pagePos + 1;
      for (let i = 0; i < splitIndex; i += 1) {
        childOffset += pageNode.child(i).nodeSize;
      }

      // Paragraf/başlık yalnızca birkaç satırla taşıyorsa tamamını sonraki
      // sayfaya atmak yerine sığan satırlarda böl: kalan kısım sonraki sayfaya
      // akar (PDF/Word akışıyla aynı). Tablo/liste gibi bloklar bütün taşınır.
      const overflowNode = pageNode.child(splitIndex);
      if (
        (overflowNode.type.name === 'paragraph' || overflowNode.type.name === 'heading') &&
        children[splitIndex]
      ) {
        const overflowElement = children[splitIndex];
        const overflowStyle = getComputedStyle(overflowElement);
        const overflowMarginBottom = (parseFloat(overflowStyle.marginBottom) || 0) * scale;
        const splitPos = findParagraphSplitPosition(
          editor,
          overflowElement,
          childOffset,
          overflowNode.nodeSize,
          limit - overflowMarginBottom,
        );
        if (splitPos !== null) {
          const tr = tagPaginationTransaction(
            editor.state.tr.split(splitPos, 1),
            sourceTransaction,
          );
          // Bölünen paragrafın ikinci parçası "devam" işaretlenir; sonraki
          // düzenlemelerde aynı paragrafın parçaları birleştirilebilsin.
          const splitPage = tr.doc.child(index);
          if (splitIndex + 1 < splitPage.childCount) {
            let remainderPos = pagePos + 1;
            for (let i = 0; i <= splitIndex; i += 1) {
              remainderPos += splitPage.child(i).nodeSize;
            }
            const remainder = splitPage.child(splitIndex + 1);
            if (remainder.type.name === 'paragraph' || remainder.type.name === 'heading') {
              tr.setNodeMarkup(remainderPos, undefined, {
                ...remainder.attrs,
                continuation: true,
              });
            }
          }
          editor.view.dispatch(tr);
          changed = true;
          break;
        }
      }

      // Taşan ilk gövde bloğu (ör. tam sayfa resim) bölünemiyorsa yerinde kalır;
      // ardındaki bloklar sonraki sayfaya taşınır (yoksa sayfa taşması kalır).
      const moveStart = paginationMoveStart({
        overflowIndex: splitIndex,
        firstBody,
        endIndex,
        limit,
      });
      if (moveStart === null) continue;
      let moveOffset = pagePos + 1;
      for (let i = 0; i < moveStart; i += 1) {
        moveOffset += pageNode.child(i).nodeSize;
      }
      // Taşınan gövde blokları; altbilgi (varsa) kaynak sayfada son çocuk kalır.
      const movingNodes: import('@tiptap/pm/model').Node[] = [];
      let movedEnd = moveOffset;
      for (let i = moveStart; i < endIndex; i += 1) {
        movingNodes.push(pageNode.child(i));
        movedEnd += pageNode.child(i).nodeSize;
      }
      if (movingNodes.length === 0) continue;

      const selectionFrom = editor.state.selection.from;
      const imageSelected = isImageSelected(editor);
      const tr = tagPaginationTransaction(editor.state.tr, sourceTransaction);
      const nextIndex = index + 1;
      if (nextIndex < doc.childCount) {
        // Sonraki sayfa zaten varsa taşan blokları onun gövde başına (üstbilgi
        // varsa altına) ekle: her düzenlemede yeni sayfa açmak yerine akış
        // mevcut sayfaları doldurur (satır satır sayfa çoğalmasını önler).
        const nextPage = doc.child(nextIndex);
        const nextPagePos = pagePos + pageNode.nodeSize;
        const nextHeader =
          nextPage.firstChild?.type.name === 'documentHeader' ? nextPage.firstChild : null;
        const insertPos = nextPagePos + 1 + (nextHeader ? nextHeader.nodeSize : 0);
        const firstBodyIndex = nextHeader ? 1 : 0;
        const nextFirstBody =
          firstBodyIndex < nextPage.childCount ? nextPage.child(firstBodyIndex) : null;
        const joinOffset = continuationJoinOffset(movingNodes, nextFirstBody);
        tr.insert(insertPos, movingNodes);
        tr.delete(moveOffset, movedEnd);
        if (joinOffset !== null) {
          // Paragrafın iki parçası da "devam" ise birleştir (tek paragrafa dön).
          const boundary = insertPos - (movedEnd - moveOffset) + joinOffset;
          if (canJoin(tr.doc, boundary)) tr.join(boundary);
        }
      } else {
        const newPage = editor.schema.nodeFromJSON({
          type: 'page',
          content: movingNodes.map((node) => node.toJSON()),
        });
        // Yeni sayfayı ekle, sonra taşınan blokları kaynaktan sil (altbilgi hariç).
        tr.insert(pagePos + pageNode.nodeSize, newPage);
        tr.delete(moveOffset, movedEnd);
      }
      editor.view.dispatch(tr);
      // İmleç taşınan bloktaysa hedef sayfada aynı göreli konuma gider
      // (eski davranış: sayfa sonuna, tabloda son hücreye atlıyordu).
      const target = pageAtIndex(editor.state.doc, index + 1);
      let mapped: number | null = null;
      if (target) {
        const targetHeader =
          target.node.firstChild?.type.name === 'documentHeader' ? target.node.firstChild : null;
        const contentStart = target.pos + 1 + (targetHeader ? targetHeader.nodeSize : 0);
        mapped = movedCursorPosition(selectionFrom, moveOffset, movedEnd, contentStart);
      }
      restoreMovedSelection(editor, mapped, imageSelected);
      changed = true;
    }

    // 2) Yukarı akış (reflow-up): önceki sayfada boşluk varsa sonraki sayfanın
    //    ilk gövde bloğunu/satırlarını yukarı çek. Fazlası bir sonraki turda
    //    taşma pass'i tarafından satır bazlı yeniden bölünür.
    if (!changed) {
      for (let index = 0; index + 1 < doc.childCount && !changed; index += 1) {
        const current = measurePage(doc, pageElements, index);
        const next = measurePage(doc, pageElements, index + 1);
        if (!current || !next) continue;
        // Elle eklenen sayfa sınırı ("Yeni sayfa") yukarı reflow ile kaldırılmaz.
        if (next.pageNode.attrs.manualBreak === true) continue;
        if (next.firstBody >= next.endIndex) continue; // sonraki sayfada gövde yok
        const space = findPageFreeSpace(
          current.metrics,
          current.contentTop,
          current.contentBottom,
        );
        if (space.free <= 0) continue;

        const movedIndex = next.firstBody;
        const movedNode = next.pageNode.child(movedIndex);
        const movedElement = next.children[movedIndex];
        if (!movedElement) continue;
        const movedType = movedNode.type.name;
        const isTextBlock = movedType === 'paragraph' || movedType === 'heading';
        const movedStyle = getComputedStyle(movedElement);
        const marginTop = (parseFloat(movedStyle.marginTop) || 0) * next.scale;
        const marginBottom = (parseFloat(movedStyle.marginBottom) || 0) * next.scale;
        const rect = movedElement.getBoundingClientRect();
        const lastBodyNode =
          space.lastBodyIndex !== null ? current.pageNode.child(space.lastBodyIndex) : null;
        const joinContinuation = isTextBlock && shouldJoinPulledBlock(movedNode, lastBodyNode);
        let canPull: boolean;
        if (joinContinuation) {
          const lineHeight = measureFirstLineHeight(movedElement, next.scale);
          canPull = canJoinContinuationUp(space.free, lineHeight);
        } else if (isTextBlock) {
          const lineHeight = measureFirstLineHeight(movedElement, next.scale);
          canPull = canPullParagraphUp(
            space.free,
            rect.height,
            lineHeight,
            marginTop,
            marginBottom,
          );
        } else {
          canPull = wholeBlockFits(space.free, rect.height + marginTop + marginBottom);
        }
        if (!canPull) continue;

        // Hedef: mevcut sayfanın gövde sonu (altbilgi öncesi).
        const currentFooter =
          current.pageNode.lastChild?.type.name === 'documentFooter'
            ? current.pageNode.lastChild
            : null;
        const insertPos =
          current.pagePos +
          current.pageNode.nodeSize -
          1 -
          (currentFooter ? currentFooter.nodeSize : 0);
        // Kaynak: sonraki sayfanın ilk gövde bloğu.
        let moveFrom = next.pagePos + 1;
        for (let i = 0; i < movedIndex; i += 1) moveFrom += next.pageNode.child(i).nodeSize;
        const moveTo = moveFrom + movedNode.nodeSize;
        const selectionFrom = editor.state.selection.from;
        const imageSelected = isImageSelected(editor);
        const tr = tagPaginationTransaction(editor.state.tr, sourceTransaction);
        const nextBodyCount = next.endIndex - next.firstBody;
        const removeWholePage = nextBodyCount === 1 && doc.childCount > 1;
        if (removeWholePage) {
          // Son gövde bloğu alınan sayfa boş kalmasın: sayfa düğümünü kaldır.
          tr.delete(next.pagePos, next.pagePos + next.pageNode.nodeSize);
        } else {
          tr.delete(moveFrom, moveTo);
        }
        tr.insert(insertPos, movedNode);
        let joined = false;
        if (joinContinuation && canJoin(tr.doc, insertPos)) {
          tr.join(insertPos);
          joined = true;
        }
        editor.view.dispatch(tr);
        let mapped: number | null = null;
        if (selectionFrom >= moveFrom && selectionFrom < moveTo) {
          mapped = movedCursorPosition(
            selectionFrom,
            moveFrom,
            moveTo,
            joined ? insertPos - 2 : insertPos,
          );
        }
        restoreMovedSelection(editor, mapped, imageSelected);
        changed = true;
      }
    }

    if (!changed) break;
  }

  // Gövdesi olmayan (yalnız üstbilgi/altbilgi kalmış) sayfaları temizle.
  for (let cleanup = 0; cleanup < 100; cleanup += 1) {
    const doc = editor.state.doc;
    if (doc.childCount <= 1) break;
    let removed = false;
    let pagePos = 0;
    for (let index = 0; index < doc.childCount; index += 1) {
      const page = doc.child(index);
      const firstBody = page.firstChild?.type.name === 'documentHeader' ? 1 : 0;
      const endIndex =
        page.lastChild?.type.name === 'documentFooter' ? page.childCount - 1 : page.childCount;
      if (endIndex <= firstBody) {
        const tr = tagPaginationTransaction(
          editor.state.tr.delete(pagePos, pagePos + page.nodeSize),
          sourceTransaction,
        );
        editor.view.dispatch(tr);
        removed = true;
        break;
      }
      pagePos += page.nodeSize;
    }
    if (!removed) break;
  }

  // Üstbilgi/altbilgi: ilk sayfada varsa eksik sayfalara kopyala. Her sayfada
  // güncel doc yeniden okunur: önceki sayfaya eklenen üstbilgi/altbilgi
  // sonraki sayfaların `pagePos` değerini kaydırır (bayat doc yanlış konum).
  const firstDoc = editor.state.doc;
  if (firstDoc.childCount === 0) return;
  const first = firstDoc.child(0);
  const headerJSON =
    first.firstChild?.type.name === 'documentHeader' ? first.firstChild.toJSON() : null;
  const footerJSON =
    first.lastChild?.type.name === 'documentFooter' ? first.lastChild.toJSON() : null;
  if (!headerJSON && !footerJSON) return;

  for (let index = 0; index < editor.state.doc.childCount; index += 1) {
    const doc = editor.state.doc;
    const page = doc.child(index);
    const tr = tagPaginationTransaction(editor.state.tr, sourceTransaction);
    let pagePos = 0;
    for (let i = 0; i < index; i += 1) pagePos += doc.child(i).nodeSize;
    if (footerJSON && page.lastChild?.type.name !== 'documentFooter') {
      tr.insert(pagePos + page.nodeSize - 1, editor.schema.nodeFromJSON(footerJSON));
    }
    const current = tr.doc.child(index);
    if (headerJSON && current.firstChild?.type.name !== 'documentHeader') {
      tr.insert(pagePos + 1, editor.schema.nodeFromJSON(headerJSON));
    }
    if (tr.docChanged) editor.view.dispatch(tr);
  }
}

/** Belgedeki N. sayfa (transaction sonrası). */
function pageAtIndex(doc: import('@tiptap/pm/model').Node, index: number): PagePosition | null {
  let target: PagePosition | null = null;
  let current = 0;
  doc.forEach((node, offset) => {
    if (current === index && node.type.name === 'page') {
      target = { node, pos: offset };
    }
    current += 1;
  });
  return target;
}

/** Sayfa içindeki üstbilgi/altbilgi düğümünü kaldırır. */
function removePageNode(
  editor: {
    chain: () => any;
  },
  page: PagePosition,
  type: 'documentHeader' | 'documentFooter',
): void {
  let range: { from: number; to: number } | null = null;
  page.node.forEach((child, offset) => {
    if (child.type.name === type) {
      const from = page.pos + 1 + offset;
      range = { from, to: from + child.nodeSize };
    }
  });
  if (range) editor.chain().focus().deleteRange(range).run();
}
