import { useEffect, useState } from 'react';
import { A4_WIDTH_PX, computeFitScale } from './fit-scale';

export interface FitScaleState {
  /** Görsel ölçek (0.25..1). Masaüstünde 1. */
  scale: number;
  /** `.uyap-fit` sarmalayıcısının yüksekliği (px); ölçüm yoksa null. */
  fitHeight: number | null;
  /** ResizeObserver destekli mi? false ise eski (yatay kaydırmalı) davranış. */
  supported: boolean;
}

export interface FitScaleRefs extends FitScaleState {
  /** `.uyap-paper` elementine verilecek callback ref. */
  paperRef: (element: HTMLElement | null) => void;
  /** `.uyap-canvas` elementine verilecek callback ref. */
  canvasRef: (element: HTMLElement | null) => void;
}

/**
 * `.uyap-paper` genişliğine göre A4 tuvali eşit oranla küçültür
 * (UDF_EDITOR.md §2 — responsive editör).
 *
 * Callback ref kullanılır: bileşen ilk render'da DOM'a basılmasa (ör. Next.js
 * hydration / zamanlı mount) bile elementler bağlandığında efekt yeniden koşar.
 *
 * - `ResizeObserver` ile paper (genişlik) ve canvas (içerik yüksekliği) izlenir.
 * - Ölçümler `requestAnimationFrame` ile throttle edilir; aynı değerlerde
 *   state güncellenmez (observer döngüsü yok).
 * - Font yüklemesi (`document.fonts.ready`) sonrası bir kez yeniden ölçülür.
 * - `ResizeObserver` yoksa (SSR/eski ortam) `supported=false` → eski davranış.
 */
export function useFitScale(pageWidth = A4_WIDTH_PX): FitScaleRefs {
  const [paper, setPaper] = useState<HTMLElement | null>(null);
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<FitScaleState>({
    scale: 1,
    fitHeight: null,
    supported: false,
  });

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    if (!paper || !canvas) return;

    let frame: number | null = null;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const style = window.getComputedStyle(paper);
      const paddingLeft = parseFloat(style.paddingLeft) || 0;
      const paddingRight = parseFloat(style.paddingRight) || 0;
      const availableWidth = paper.clientWidth - paddingLeft - paddingRight;
      const scale = computeFitScale(availableWidth, pageWidth);
      const height = Math.ceil(canvas.scrollHeight * scale);
      setState((current) => {
        if (
          current.supported &&
          current.scale === scale &&
          current.fitHeight === height
        ) {
          return current;
        }
        return { scale, fitHeight: height, supported: true };
      });
    };

    const schedule = () => {
      if (frame !== null || cancelled) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        measure();
      });
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(paper);
    observer.observe(canvas);
    schedule();

    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts && typeof fonts.ready?.then === 'function') {
      void fonts.ready.then(() => {
        if (!cancelled) schedule();
      });
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [paper, canvas, pageWidth]);

  return { ...state, paperRef: setPaper, canvasRef: setCanvas };
}
