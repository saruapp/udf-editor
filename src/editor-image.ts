import type { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import { fitImageSize, type ImageLimits, type ImageSize } from './editor-image-size';

/** Çekilen resmin anlık boyutunu bildiren olay (`detail`: `ImageSize`). */
export const IMAGE_RESIZE_EVENT = 'udf-image-resize';

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
type Corner = (typeof CORNERS)[number];

/** Büyüyen üst/alt bilgi resminin sayfada gövdeye bıraktığı en az yer (px). */
const MIN_BODY_PX = 80;

const px = (value: string): number => Number.parseFloat(value) || 0;

/** Elemanın kendi içeriği dışında dikeyde kapladığı yer. */
function verticalExtra(style: CSSStyleDeclaration): number {
  return (
    px(style.marginTop) +
    px(style.marginBottom) +
    px(style.paddingTop) +
    px(style.paddingBottom) +
    px(style.borderTopWidth) +
    px(style.borderBottomWidth)
  );
}

/**
 * Resmin sığabileceği en büyük alan: genişlikte bulunduğu satır, yükseklikte
 * sayfanın yazı alanı. Üst/alt bilgi büyürken gövdeye de yer kalır.
 */
function measureLimits(image: HTMLElement): ImageLimits {
  const block = image.closest<HTMLElement>('p, h1, h2, h3, h4, h5, h6, li') ?? image.parentElement!;
  const blockStyle = getComputedStyle(block);
  const maxWidth = block.clientWidth - px(blockStyle.paddingLeft) - px(blockStyle.paddingRight);

  const page = image.closest<HTMLElement>('.uyap-page');
  if (!page) return { maxWidth, maxHeight: Number.POSITIVE_INFINITY };
  const pageStyle = getComputedStyle(page);
  // Yuvarlama payı: sınırdaki resim sayfayı bir piksel bile uzatmasın.
  let maxHeight = px(pageStyle.height) - verticalExtra(pageStyle) - 2;

  // Üst ve alt bilginin kenar boşluğunun içinde duran kısmı gövdeden yer almaz.
  for (const child of Array.from(page.children) as HTMLElement[]) {
    if (!child.matches('header, footer')) continue;
    const style = getComputedStyle(child);
    const inMargin = child.matches('header')
      ? -px(style.marginTop)
      : px(pageStyle.paddingBottom) - px(style.bottom);
    maxHeight -= Math.max(child.offsetHeight - inMargin, 0);
  }
  if (image.closest('header, footer')) {
    // Üst/alt bilgi her sayfada yinelenir: en büyük gövde resmi de sığmalı.
    const bodyImages = page.parentElement!.querySelectorAll<HTMLElement>(
      '.uyap-page > :not(header, footer) img, .uyap-page > img',
    );
    const body = Math.max(MIN_BODY_PX, ...Array.from(bodyImages, (item) => item.offsetHeight + 16));
    return {
      maxWidth,
      maxHeight: Math.max(maxHeight + image.offsetHeight - body, image.offsetHeight),
    };
  }
  for (let node = image.parentElement; node && node !== page; node = node.parentElement) {
    maxHeight -= verticalExtra(getComputedStyle(node));
  }
  return { maxWidth, maxHeight: Math.max(maxHeight, 0) };
}

/**
 * Eklenecek resmin boyutu. UYAP resmin bir pikselini bir punto sayar; imlecin
 * bulunduğu satıra ya da hücreye sığmayan resim oranını koruyarak küçülür.
 */
export function insertedImageSize(editor: Editor, natural: ImageSize): ImageSize {
  const width = (natural.width * 96) / 72;
  const { node } = editor.view.domAtPos(editor.state.selection.from);
  const element = node instanceof HTMLElement ? node : node.parentElement;
  if (!element) return { width, height: (natural.height * 96) / 72 };
  const { maxWidth, maxHeight } = measureLimits(element);
  // Dar hücrede en küçük kenar sınırı uygulanmaz; resim hücreyi taşırmasın.
  return fitImageSize(width, natural.width / natural.height, {
    maxWidth: maxWidth > 0 ? maxWidth : width,
    maxHeight: maxHeight > 0 ? maxHeight : Number.POSITIVE_INFINITY,
  });
}

/** Belgedeki boyut; yazılı değilse ekrandaki. */
function currentSize(node: ProseMirrorNode, image: HTMLElement): ImageSize {
  const width = Number(node.attrs.width);
  const height = Number(node.attrs.height);
  return width > 0 && height > 0
    ? { width, height }
    : { width: image.offsetWidth, height: image.offsetHeight };
}

export interface SelectedImage {
  pos: number;
  element: HTMLImageElement;
  size: ImageSize;
}

/** Tek başına seçili ve değiştirilebilir resim. */
export function selectedImage(editor: Editor): SelectedImage | null {
  const { selection } = editor.state;
  if (!editor.isEditable || !(selection instanceof NodeSelection)) return null;
  if (selection.node.type.name !== 'image') return null;
  const dom = editor.view.nodeDOM(selection.from);
  const element = dom instanceof HTMLElement ? dom.querySelector('img') : null;
  if (!element) return null;
  return { pos: selection.from, element, size: currentSize(selection.node, element) };
}

function commitSize(editor: Editor, pos: number, size: ImageSize): void {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== 'image') return;
  if (Number(node.attrs.width) === size.width && Number(node.attrs.height) === size.height) return;
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...size });
  tr.setSelection(NodeSelection.create(tr.doc, pos));
  // Yazının hemen ardından boyutlandırmak ayrı bir geri alma adımıdır.
  editor.view.dispatch(closeHistory(tr));
}

/** Seçili resmi istenen genişliğe, oranı ve sınırları koruyarak getirir. */
export function resizeSelectedImage(
  editor: Editor,
  requestedWidth: (image: SelectedImage) => { width: number; ratio: number },
): void {
  const image = selectedImage(editor);
  if (!image) return;
  const { width, ratio } = requestedWidth(image);
  commitSize(editor, image.pos, fitImageSize(width, ratio, measureLimits(image.element)));
}

/** Resim ve köşe tutamaçları. Tutamaçlar yalnız ekrandadır, belgeye yazılmaz. */
class ImageView implements NodeView {
  readonly dom = document.createElement('span');
  private readonly image = document.createElement('img');
  private stopDrag: (() => void) | null = null;

  constructor(
    private node: ProseMirrorNode,
    private readonly editor: Editor,
    private readonly getPos: () => number | undefined,
  ) {
    this.dom.className = 'uyap-image';
    this.dom.dataset.resizeContainer = '';
    this.image.draggable = false;
    this.dom.append(this.image, ...CORNERS.map((corner) => this.createHandle(corner)));
    this.render();
  }

  update(node: ProseMirrorNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add('ProseMirror-selectednode');
    this.dom.classList.toggle('is-resizable', this.editor.isEditable);
  }

  deselectNode(): void {
    this.stopDrag?.();
    this.dom.classList.remove('ProseMirror-selectednode', 'is-resizable');
  }

  /** Tutamaç olayları editöre gitmez; yoksa resim sürüklenip taşınırdı. */
  stopEvent(event: Event): boolean {
    return event.target instanceof HTMLElement && 'resizeHandle' in event.target.dataset;
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    this.stopDrag?.();
  }

  private render(): void {
    const { src, alt, title, width, height } = this.node.attrs;
    if (this.image.getAttribute('src') !== src) this.image.setAttribute('src', src ?? '');
    for (const [name, value] of Object.entries({ alt, title })) {
      if (value) this.image.setAttribute(name, value);
      else this.image.removeAttribute(name);
    }
    this.show(width, height);
  }

  private show(width: unknown, height: unknown): void {
    const [w, h] = [Number(width), Number(height)];
    const sized = w > 0 && h > 0;
    // Belgedeki ölçü değişmez; yazı alanına sığmayan resim oranıyla küçük görünür.
    this.dom.style.width = sized
      ? `min(${w}px, 100%, calc(var(--uyap-image-h) * ${w / h}))`
      : '';
    this.image.style.aspectRatio = sized ? `${w} / ${h}` : '';
    this.image.style.width = sized ? '100%' : w > 0 ? `${w}px` : '';
    this.image.style.height = sized ? 'auto' : h > 0 ? `${h}px` : '';
  }

  private createHandle(corner: Corner): HTMLElement {
    const handle = document.createElement('span');
    handle.dataset.resizeHandle = corner;
    handle.addEventListener('pointerdown', (event) => this.startDrag(event, handle, corner));
    for (const type of ['mousedown', 'dragstart']) {
      handle.addEventListener(type, (event) => event.preventDefault());
    }
    return handle;
  }

  private startDrag(event: PointerEvent, handle: HTMLElement, corner: Corner): void {
    if (event.button !== 0 || this.stopDrag) return;
    event.preventDefault();
    const start = currentSize(this.node, this.image);
    if (!(start.width > 0 && start.height > 0)) return;
    const ratio = start.width / start.height;
    const limits = measureLimits(this.image);
    // Sayfa dar ekranda küçültülür; fare farkı belge pikseline çevrilir.
    const scale = this.image.getBoundingClientRect().width / this.image.offsetWidth || 1;
    // Köşenin, resim kendi boyu kadar büyüyünce aldığı yol. Ortalı resim iki
    // yana birden açıldığı için köşesi yarı hızla gider.
    const centered = getComputedStyle(this.dom.parentElement!).textAlign === 'center';
    const pathX = start.width * (corner.endsWith('right') ? 1 : -1) * (centered ? 0.5 : 1);
    const pathY = start.height * (corner.startsWith('bottom') ? 1 : -1);
    let size: ImageSize | null = null;

    const move = (next: PointerEvent): void => {
      if (next.pointerId !== event.pointerId) return;
      const dx = (next.clientX - event.clientX) / scale;
      const dy = (next.clientY - event.clientY) / scale;
      const growth = (dx * pathX + dy * pathY) / (pathX ** 2 + pathY ** 2);
      size = fitImageSize(start.width * (1 + growth), ratio, limits);
      this.show(size.width, size.height);
      this.dom.dispatchEvent(new CustomEvent(IMAGE_RESIZE_EVENT, { bubbles: true, detail: size }));
    };
    const finish = (next: PointerEvent): void => {
      if (next.pointerId !== event.pointerId) return;
      const final = size;
      const pos = this.getPos();
      this.stopDrag?.();
      if (final && pos !== undefined) commitSize(this.editor, pos, final);
    };
    const cancel = (): void => this.stopDrag?.();
    const cancelOnEscape = (key: KeyboardEvent): void => {
      if (key.key !== 'Escape') return;
      key.preventDefault();
      key.stopPropagation();
      cancel();
    };

    // Bitişte ekran belgedeki boyuta döner; kaydedilen boyut `update` ile gelir.
    this.stopDrag = () => {
      this.stopDrag = null;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', finish);
      handle.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', cancelOnEscape, true);
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      this.show(this.node.attrs.width, this.node.attrs.height);
      this.dom.dispatchEvent(new CustomEvent(IMAGE_RESIZE_EVENT, { bubbles: true, detail: null }));
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', cancelOnEscape, true);
  }
}

/**
 * Belge resmi: satır içidir. UDF'te resim paragrafın parçasıdır; blok olsaydı
 * paragrafı böler, yanındaki yazıdan ve hizasından ayrılırdı
 * (UDF_EDITOR.md §15). Boyutu köşelerinden çekerek değişir (§16).
 */
export const DocumentImage = Image.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => new ImageView(node, editor, getPos);
  },
}).configure({ allowBase64: true, inline: true });
