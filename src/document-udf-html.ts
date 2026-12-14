/**
 * UDF HTML (sunucu render çıktısı) yardımcıları (SPEC §9.53).
 *
 * Kayıtlı bir UDF'i editörde düzenlemek için `flow` HTML'inin `<body>` içeriği
 * alınır; kenar boşlukları render çıktısındaki `@page` kuralından (pt → cm)
 * okunur — belge kendi `pageFormat`'ını korur.
 */
import type { UdfEditorMargins } from './types';

/** Tam HTML dokümanından `<body>` içeriğini çıkarır. */
export function bodyOfDocument(html: string): string {
  const match = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
  return (match ? match[1] : html).trim();
}

const PAGE_MARGIN = /@page\s*\{[^}]*margin:\s*([^;}]+)/i;

/** 1 pt = 2.54/72 cm, iki ondalık. */
function ptToCm(value: string): number | null {
  const numeric = Number.parseFloat(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.round(((numeric * 2.54) / 72) * 100) / 100;
}

/** A4 varsayılanı (cm) — `@page` kuralı okunamazsa. */
const FALLBACK_MARGINS: UdfEditorMargins = {
  top: 1.5,
  right: 1.5,
  bottom: 1.5,
  left: 1.5,
};

/**
 * Render çıktısındaki `@page { margin: top right bottom left }` değerini cm'e
 * çevirir. Eksik/kısa değerde güvenli A4 varsayılanı döner.
 */
export function marginsFromDocumentHtml(html: string): UdfEditorMargins {
  const match = PAGE_MARGIN.exec(html);
  if (!match) return { ...FALLBACK_MARGINS };
  const parts = match[1]
    .trim()
    .split(/\s+/)
    .map(ptToCm)
    .filter((value): value is number => value !== null);
  if (parts.length === 1) {
    const [all] = parts;
    return { top: all, right: all, bottom: all, left: all };
  }
  if (parts.length === 2) {
    const [vertical, horizontal] = parts;
    return { top: vertical, right: horizontal, bottom: vertical, left: horizontal };
  }
  if (parts.length >= 4) {
    const [top, right, bottom, left] = parts;
    return { top, right, bottom, left };
  }
  return { ...FALLBACK_MARGINS };
}
