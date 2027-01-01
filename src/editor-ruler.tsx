import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/**
 * Yatay sekme cetveli (cm) — UYAP mantığıyla **seçime** uygular.
 *
 * - Ölçü: sayfa genişliği (21 cm) sabit; marjlar gri bölge, sıfır sol metin
 *   sınırıdır. Duraklar `sol marj + cm` konumunda çizilir (kâğıttaki sekme
 *   motoruyla aynı referans).
 * - Tıkla: durak ekle · Sürükle: taşı (0,1 cm) · Cetvel dışına bırak: kaldır.
 * - Klavye: ←/→ taşır, Delete kaldırır; `Escape` sürüklemeyi iptal eder.
 * - Girinti işaretleri: ilk satır / sol / sağ (UYAP'taki gibi ayrı).
 * - Yalnızca **değiştirilen** durak 0,1 cm'ye yuvarlanır; diğer durakların
 *   kayıtlı hassasiyeti korunur (ör. 2,54 cm → 2,54).
 */
export interface RulerIndents {
  firstLineCm: number;
  leftCm: number;
  rightCm: number;
}

export interface EditorRulerProps {
  /** Seçimdeki duraklar (cm, metin alanına göre). */
  stopsCm: readonly number[];
  onChange: (stopsCm: number[]) => void;
  indents?: RulerIndents;
  onIndentsChange?: (indents: RulerIndents) => void;
  /** Sayfa kenar boşlukları (cm). */
  margins: { left: number; right: number };
  /** Sayfa genişliği (cm). Varsayılan A4: 21. */
  pageWidthCm?: number;
  disabled?: boolean;
}

type DragKind = 'stop' | 'first' | 'left' | 'right';
interface DragState {
  kind: DragKind;
  index?: number;
  value: number;
}

const STEP = 0.1;
const roundStep = (value: number) => Math.round(value / STEP) * STEP;
const round1 = (value: number) => Math.round(value * 10) / 10;

export function EditorRuler({
  stopsCm,
  onChange,
  indents = { firstLineCm: 0, leftCm: 0, rightCm: 0 },
  onIndentsChange,
  margins,
  pageWidthCm = 21,
  disabled = false,
}: EditorRulerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const cancelledRef = useRef(false);
  const textWidth = Math.max(pageWidthCm - margins.left - margins.right, 1);
  const toPercent = (cmFromPageLeft: number) =>
    `${(cmFromPageLeft / pageWidthCm) * 100}%`;

  /** Sayfanın solundan cm (marj dahil). */
  const pageCmFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return ((clientX - rect.left) / rect.width) * pageWidthCm;
  };
  /** Metin alanına göre cm. */
  const textCmFromClientX = (clientX: number): number =>
    pageCmFromClientX(clientX) - margins.left;

  // Sürükleme sırasında Escape → iptal (belgeye yazma yok).
  useEffect(() => {
    if (!drag) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancelledRef.current = true;
        setDrag(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drag]);

  const commitStops = (next: number[]) => {
    const unique = Array.from(new Set(next))
      .filter((cm) => cm > 0 && cm <= textWidth)
      .sort((a, b) => a - b);
    onChange(unique);
  };

  const applyStopMove = (index: number, value: number, remove: boolean) => {
    const next = [...stopsCm];
    if (remove) {
      next.splice(index, 1);
    } else {
      const cm = Math.max(STEP, Math.min(textWidth, roundStep(value)));
      next[index] = cm;
    }
    commitStops(next);
  };

  const addStopAt = (clientX: number) => {
    if (disabled) return;
    const cm = textCmFromClientX(clientX);
    if (cm <= 0 || cm > textWidth) return;
    if ([...stopsCm].some((existing) => Math.abs(existing - cm) < 0.05)) return;
    commitStops([...stopsCm, roundStep(cm)]);
  };

  const startDrag =
    (kind: DragKind, initial: number, index?: number) =>
    (event: ReactPointerEvent) => {
      if (disabled) return;
      event.stopPropagation();
      event.preventDefault();
      cancelledRef.current = false;
      (event.currentTarget as HTMLElement).setPointerCapture?.(
        event.pointerId,
      );
      setDrag({ kind, index, value: initial });
    };

  const moveDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    event.preventDefault();
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const insideX =
      event.clientX >= rect.left && event.clientX <= rect.right;
    if (drag.kind === 'stop') {
      const cm = Math.max(
        STEP,
        Math.min(textWidth, textCmFromClientX(event.clientX)),
      );
      setDrag({ ...drag, value: roundStep(cm) });
      return;
    }
    // Girintiler: 0..textWidth arasında, yatay sınırda kırp.
    let cm = Math.max(0, Math.min(textWidth, textCmFromClientX(event.clientX)));
    if (!insideX) cm = event.clientX < rect.left ? 0 : textWidth;
    setDrag({ ...drag, value: roundStep(cm) });
  };

  const endDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    const cancelled = cancelledRef.current;
    cancelledRef.current = false;
    const rect = trackRef.current?.getBoundingClientRect();
    const outside =
      !rect ||
      event.clientX < rect.left - 8 ||
      event.clientX > rect.right + 8 ||
      event.clientY < rect.top - 12 ||
      event.clientY > rect.bottom + 12;
    const finished = drag;
    setDrag(null);
    if (cancelled || event.type === 'pointercancel') return;

    if (finished.kind === 'stop' && finished.index !== undefined) {
      applyStopMove(finished.index, finished.value, outside);
      return;
    }
    if (finished.kind === 'stop') return;
    const next: RulerIndents = { ...indents };
    if (finished.kind === 'first') {
      next.firstLineCm = round1(finished.value - indents.leftCm);
    }
    if (finished.kind === 'left') next.leftCm = round1(finished.value);
    if (finished.kind === 'right') next.rightCm = round1(finished.value);
    onIndentsChange?.(next);
  };

  const nudgeStop = (index: number, delta: number) => {
    if (disabled) return;
    applyStopMove(index, stopsCm[index] + delta, false);
  };

  const nudgeIndent = (kind: DragKind, delta: number) => {
    if (disabled || !onIndentsChange) return;
    const next: RulerIndents = { ...indents };
    if (kind === 'first') {
      next.firstLineCm = round1(
        Math.max(-textWidth, Math.min(textWidth, indents.firstLineCm + delta)),
      );
    } else if (kind === 'left') {
      next.leftCm = round1(Math.max(0, indents.leftCm + delta));
    } else {
      next.rightCm = round1(
        Math.max(0, Math.min(textWidth, indents.rightCm + delta)),
      );
    }
    onIndentsChange(next);
  };

  const removeStop = (index: number) => {
    if (disabled) return;
    applyStopMove(index, 0, true);
  };

  const stops = stopsCm.map((cm, index) =>
    drag && drag.kind === 'stop' && drag.index === index ? drag.value : cm,
  );
  const shown = {
    first:
      drag?.kind === 'first'
        ? drag.value
        : Math.max(0, indents.leftCm + indents.firstLineCm),
    left: drag?.kind === 'left' ? drag.value : indents.leftCm,
    right: drag?.kind === 'right' ? drag.value : indents.rightCm,
  };

  const ticks = Array.from(
    { length: Math.floor(pageWidthCm) + 1 },
    (_, index) => index,
  );
  const textStart = margins.left;
  const textEnd = pageWidthCm - margins.right;

  return (
    <div className="uyap-ruler" aria-label="Sekme cetveli">
      <div
        ref={trackRef}
        className={disabled ? 'uyap-ruler-track is-disabled' : 'uyap-ruler-track'}
        role="presentation"
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          addStopAt(event.clientX);
        }}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span
          className="uyap-ruler-margin"
          style={{ left: 0, width: toPercent(margins.left) }}
          aria-hidden="true"
        />
        <span
          className="uyap-ruler-margin"
          style={{
            left: toPercent(textEnd),
            width: toPercent(margins.right),
          }}
          aria-hidden="true"
        />
        {ticks.map((cm) => (
          <span
            key={cm}
            className={cm % 5 === 0 ? 'uyap-ruler-tick is-major' : 'uyap-ruler-tick'}
            style={{ left: toPercent(cm) }}
            aria-hidden="true"
          >
            {cm}
          </span>
        ))}
        <span
          className="uyap-ruler-zero"
          style={{ left: toPercent(textStart) }}
          aria-hidden="true"
        />
        {stops.map((cm, index) => {
          const active = drag?.kind === 'stop' && drag.index === index;
          return (
            <button
              key={`stop-${index}`}
              type="button"
              className={active ? 'uyap-ruler-stop is-dragging' : 'uyap-ruler-stop'}
              style={{ left: toPercent(textStart + cm) }}
              aria-label={`Sekme durağı ${cm} cm`}
              data-tip={`${cm} cm — sürükle taşı, cetvel dışına bırak kaldır`}
              disabled={disabled}
              onPointerDown={startDrag('stop', cm, index)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  nudgeStop(index, -STEP);
                } else if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  nudgeStop(index, STEP);
                } else if (event.key === 'Delete' || event.key === 'Backspace') {
                  event.preventDefault();
                  removeStop(index);
                }
              }}
            />
          );
        })}
        {onIndentsChange && (
          <>
            <button
              type="button"
              className="uyap-ruler-indent uyap-ruler-indent-left"
              style={{ left: toPercent(textStart + shown.left) }}
              aria-label={`Sol girinti ${shown.left} cm`}
              data-tip="Sol paragraf girintisi"
              disabled={disabled}
              onPointerDown={startDrag('left', indents.leftCm)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') nudgeIndent('left', -STEP);
                if (event.key === 'ArrowRight') nudgeIndent('left', STEP);
              }}
            />
            <button
              type="button"
              className="uyap-ruler-indent uyap-ruler-indent-first"
              style={{ left: toPercent(textStart + shown.first) }}
              aria-label={`İlk satır girintisi ${round1(indents.firstLineCm)} cm`}
              data-tip="İlk satır girintisi"
              disabled={disabled}
              onPointerDown={startDrag('first', indents.leftCm + indents.firstLineCm)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') nudgeIndent('first', -STEP);
                if (event.key === 'ArrowRight') nudgeIndent('first', STEP);
              }}
            />
            <button
              type="button"
              className="uyap-ruler-indent uyap-ruler-indent-right"
              style={{ left: toPercent(textEnd - shown.right) }}
              aria-label={`Sağ girinti ${shown.right} cm`}
              data-tip="Sağ paragraf girintisi"
              disabled={disabled}
              onPointerDown={startDrag('right', indents.rightCm)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') nudgeIndent('right', STEP);
                if (event.key === 'ArrowRight') nudgeIndent('right', -STEP);
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
