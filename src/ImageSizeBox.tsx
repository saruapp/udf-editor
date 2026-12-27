import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  IMAGE_RESIZE_EVENT,
  resizeSelectedImage,
  selectedImage,
  type SelectedImage,
} from './editor-image';
import { cmToPx, formatCm, parseCm, type ImageSize } from './editor-image-size';

const GAP_PX = 14;

/**
 * Seçili resmin altında duran boyut kutusu (UDF_EDITOR.md §16).
 *
 * Küçültülen sayfanın dışında, `.uyap-fit` içinde durur: telefonda da okunur
 * boydadır ve belgeye karışmaz.
 */
export function ImageSizeBox({ editor, scale }: { editor: Editor; scale: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<SelectedImage | null>(null);
  const [live, setLive] = useState<ImageSize | null>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });

  useEffect(() => {
    const sync = () => setImage(selectedImage(editor));
    const onResize = (event: Event) => setLive((event as CustomEvent<ImageSize | null>).detail);
    const { dom } = editor.view;
    sync();
    editor.on('transaction', sync);
    dom.addEventListener(IMAGE_RESIZE_EVENT, onResize);
    return () => {
      editor.off('transaction', sync);
      dom.removeEventListener(IMAGE_RESIZE_EVENT, onResize);
    };
  }, [editor]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const area = box?.offsetParent;
    if (!box || !area || !image) return;
    const areaRect = area.getBoundingClientRect();
    const rect = image.element.getBoundingClientRect();
    const centered = rect.left - areaRect.left + (rect.width - box.offsetWidth) / 2;
    const left = Math.max(0, Math.min(centered, areaRect.width - box.offsetWidth));
    const top = rect.bottom - areaRect.top + GAP_PX;
    setPlace((current) => (current.left === left && current.top === top ? current : { left, top }));
  }, [image, live, scale]);

  if (!image) return null;
  const size = live ?? image.size;
  const ratio = image.size.width / image.size.height;
  const resize = (width: number) => resizeSelectedImage(editor, () => ({ width, ratio }));

  return (
    <div
      ref={boxRef}
      role="group"
      aria-label="Resim boyutu"
      className="uyap-image-size"
      style={{ transform: `translate(${place.left}px, ${place.top}px)` }}
    >
      <CmField label="Genişlik (cm)" mark="G" px={size.width} onCommit={resize} />
      <span aria-hidden="true">×</span>
      <CmField
        label="Yükseklik (cm)"
        mark="Y"
        px={size.height}
        onCommit={(height) => resize(height * ratio)}
      />
      <span aria-hidden="true">cm</span>
      <button
        type="button"
        onClick={() =>
          resizeSelectedImage(editor, ({ element }) => ({
            width: element.naturalWidth,
            ratio: element.naturalWidth / element.naturalHeight,
          }))
        }
      >
        Asıl boyut
      </button>
    </div>
  );
}

function CmField({
  label,
  mark,
  px,
  onCommit,
}: {
  label: string;
  mark: string;
  px: number;
  onCommit: (px: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = formatCm(px);

  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const cm = parseCm(draft);
    if (cm !== null && draft.trim() !== shown) onCommit(cmToPx(cm));
  };

  return (
    <label>
      <span aria-hidden="true">{mark}</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={draft ?? shown}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setDraft(null);
        }}
      />
    </label>
  );
}
