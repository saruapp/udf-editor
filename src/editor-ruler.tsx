import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * Yatay sekme cetveli (cm) — UYAP'taki gibi **seçime** uygular.
 *
 * - Boş alana tıkla → durak ekle.
 * - Durağı sürükle → taşı (0,1 cm adım).
 * - Durağı cetvel dışına sürükle → kaldır.
 * - Klavye: ←/→ taşır, Delete/Backspace kaldırır.
 *
 * Cetvel ile Paragraf Özellikleri aynı değeri (cm listesi) kullanır.
 */
export interface EditorRulerProps {
  /** Seçimdeki duraklar (cm) — çapa paragraftan. */
  stopsCm: readonly number[];
  /** Yeni durak listesi (cm); seçimdeki tüm paragraflara uygulanır. */
  onChange: (stopsCm: number[]) => void;
  /** Metin alanı genişliği (cm): sayfa − sol/sağ marj. */
  widthCm: number;
  disabled?: boolean;
}

const round = (value: number) => Math.round(value * 10) / 10;

export function EditorRuler({
  stopsCm,
  onChange,
  widthCm,
  disabled = false,
}: EditorRulerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ index: number; cm: number } | null>(null);

  const width = Math.max(widthCm, 1);
  const shown = stopsCm.map((cm, index) =>
    drag && drag.index === index ? drag.cm : cm,
  );

  const cmFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return round(((clientX - rect.left) / rect.width) * width);
  };

  const commit = (next: number[]) => {
    const unique = Array.from(new Set(next.map(round)))
      .filter((cm) => cm > 0 && cm <= width)
      .sort((a, b) => a - b);
    onChange(unique);
  };

  const addAt = (cm: number) => {
    if (disabled) return;
    if (cm <= 0 || cm > width) return;
    commit([...shown, cm]);
  };

  const startDrag = (index: number) => (event: ReactPointerEvent) => {
    if (disabled) return;
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    setDrag({ index, cm: shown[index] });
  };

  const moveDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    event.preventDefault();
    const cm = Math.max(0, Math.min(width, cmFromClientX(event.clientX)));
    setDrag({ index: drag.index, cm: round(cm) });
  };

  const endDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    const rect = trackRef.current?.getBoundingClientRect();
    const outside =
      !rect ||
      event.clientX < rect.left - 8 ||
      event.clientX > rect.right + 8 ||
      event.clientY < rect.top - 12 ||
      event.clientY > rect.bottom + 12;
    const next = shown.map((cm, index) => (index === drag.index ? drag.cm : cm));
    setDrag(null);
    if (outside) {
      commit(next.filter((_, index) => index !== drag.index));
      return;
    }
    commit(next);
  };

  const nudge = (index: number, delta: number) => {
    if (disabled) return;
    const next = stopsCm.map((cm, current) =>
      current === index ? round(cm + delta) : cm,
    );
    commit(next);
  };

  const removeAt = (index: number) => {
    if (disabled) return;
    commit(stopsCm.filter((_, current) => current !== index));
  };

  const ticks = Array.from({ length: Math.floor(width) + 1 }, (_, index) => index);

  return (
    <div className="uyap-ruler" aria-label="Sekme cetveli">
      <div
        ref={trackRef}
        className={disabled ? 'uyap-ruler-track is-disabled' : 'uyap-ruler-track'}
        role="presentation"
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          addAt(cmFromClientX(event.clientX));
        }}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {ticks.map((cm) => (
          <span
            key={cm}
            className={cm % 5 === 0 ? 'uyap-ruler-tick is-major' : 'uyap-ruler-tick'}
            style={{ left: `${(cm / width) * 100}%` }}
            aria-hidden="true"
          >
            {cm % 5 === 0 ? cm : ''}
          </span>
        ))}
        {shown.map((cm, index) => {
          const active = drag?.index === index;
          return (
            <button
              key={`stop-${index}`}
              type="button"
              className={active ? 'uyap-ruler-stop is-dragging' : 'uyap-ruler-stop'}
              style={{ left: `${(cm / width) * 100}%` }}
              aria-label={`Sekme durağı ${cm} cm`}
              title={`${cm} cm — sürükle taşı, cetvel dışına bırak kaldır`}
              disabled={disabled}
              onPointerDown={startDrag(index)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  nudge(index, -0.1);
                } else if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  nudge(index, 0.1);
                } else if (event.key === 'Delete' || event.key === 'Backspace') {
                  event.preventDefault();
                  removeAt(index);
                }
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
