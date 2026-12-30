/**
 * Paragraf Özellikleri — stil ayrıştırma ve cm→pt dönüşümü.
 *
 * UYAP arayüzü mesafeleri cm gösterir; UDF/CSS punto kullanır.
 */
export const CM_TO_PT = 28.3465;

export function cmToPt(value: number): number {
  return Math.round(value * CM_TO_PT * 100) / 100;
}

export function ptToCm(value: number): number {
  return Math.round((value / CM_TO_PT) * 100) / 100;
}

/** Satır içi stil dizesini anahtar/değer haritasına çevirir. */
export function parseInlineStyle(style: string | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  String(style ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      const index = part.indexOf(':');
      if (index === -1) return;
      map.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
    });
  return map;
}

export function styleToString(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([key, value]) => `${key}:${value}`)
    .join(';');
}

export interface ParagraphProperties {
  lineSpacing: string;
  spaceBeforeCm: number;
  spaceAfterCm: number;
  leftIndentCm: number;
  rightIndentCm: number;
  firstLineIndentCm: number;
  hanging: boolean;
  tabStopsCm: string;
}

export const EMPTY_PARAGRAPH_PROPERTIES: ParagraphProperties = {
  lineSpacing: '1.0',
  spaceBeforeCm: 0,
  spaceAfterCm: 0,
  leftIndentCm: 0,
  rightIndentCm: 0,
  firstLineIndentCm: 0,
  hanging: false,
  tabStopsCm: '',
};

function numericPt(map: Map<string, string>, key: string): number {
  const value = Number.parseFloat(map.get(key) ?? '');
  return Number.isFinite(value) ? value : 0;
}

/**
 * Durak listesini pt'e çözer (toleranslı): virgül/boşluk ayırıcı, `pt` soneki
 * ve `TabSet` üçlüsü kabul edilir.
 */
export function parseTabStopsPt(value: string | null | undefined): number[] {
  if (!value) return [];
  return String(value)
    .split(/[\s,]+/)
    .map((token) => Number.parseFloat(token))
    .filter((pt) => Number.isFinite(pt) && pt > 0)
    .sort((a, b) => a - b);
}

/** Durakları cm listesine çevirir (diyalog/cetvel gösterimi). */
export function tabStopsToCm(value: string | null | undefined): number[] {
  return parseTabStopsPt(value).map((pt) => ptToCm(pt));
}

/** cm listesini satır içi `tab-stops` değerine çevirir (`70.87pt 212.6pt`). */
export function tabStopsCssValue(stopsCm: readonly number[]): string {
  return stopsCm
    .filter((cm) => Number.isFinite(cm) && cm > 0)
    .sort((a, b) => a - b)
    .map((cm) => `${cmToPt(cm)}pt`)
    .join(' ');
}

/**
 * Yerinden oynamayan durağın dosyadaki yazımını (hiza, dolgu, kesirli konum)
 * korur. Pencere ve cetvel durakları cm'ye yuvarlayıp yalnız konumunu gösterir.
 */
export function keepTabStops(
  previous: string | null | undefined,
  next: string | null,
): string | null {
  if (!next || !previous) return next;
  const known = previous.split(/[\s,]+/).filter(Boolean);
  return next
    .split(/\s+/)
    .map(
      (stop) =>
        known.find(
          (old) => Math.abs(Number.parseFloat(old) - Number.parseFloat(stop)) < 0.3,
        ) ?? stop,
    )
    .join(' ');
}

/**
 * Mevcut paragraf stilinden diyalog değerlerini okur.
 *
 * `tabStops` ayrıca verilebilir: editör düğümü durakları `style` yerine
 * `data-tab-stops` attribute'unda tutar (yeniden açınca kayıtlı görünsün).
 */
export function readParagraphProperties(
  style: string | null | undefined,
  tabStops?: string | null,
): ParagraphProperties {
  const map = parseInlineStyle(style);
  const firstLine = numericPt(map, 'text-indent');
  const tabStopsValue = tabStops || map.get('tab-stops') || '';
  const tabsCm = parseTabStopsPt(tabStopsValue)
    .map((pt) => ptToCm(pt))
    .join(', ');
  // CSS'te `line-height:1` tek satır demektir; pencere değeri `1.0` gösterir.
  const rawLineSpacing = map.get('line-height') ?? '1.0';
  return {
    lineSpacing: rawLineSpacing === '1' ? '1.0' : rawLineSpacing,
    spaceBeforeCm: ptToCm(numericPt(map, 'margin-top')),
    spaceAfterCm: ptToCm(numericPt(map, 'margin-bottom')),
    leftIndentCm: ptToCm(numericPt(map, 'margin-left')),
    rightIndentCm: ptToCm(numericPt(map, 'margin-right')),
    firstLineIndentCm: ptToCm(Math.abs(firstLine)),
    hanging: firstLine < 0,
    tabStopsCm: tabsCm,
  };
}

/**
 * Paragrafın ölçü özniteliklerini (`lineHeight`, `indentLeft`…) `style`
 * metnine çevirir (SPEC §9.85 Gerekçe C).
 *
 * Ölçü tek yerde durur: belgeden okunan `style`'daki ölçüler ayrı
 * özniteliklere taşınır (`editor-nodes.ts`), pencere ve cetvel değeri bu
 * özniteliklerden okur. Böylece 0 ve 1,0 gerçekten yazılabilir; eski `style`
 * değeri geri gelmez.
 */
export function measureStyle(attrs: Record<string, unknown>): string {
  const parts: string[] = [];
  if (attrs.lineHeight) parts.push(`line-height:${attrs.lineHeight}`);
  if (attrs.spaceBefore) parts.push(`margin-top:${attrs.spaceBefore}`);
  if (attrs.spaceAfter) parts.push(`margin-bottom:${attrs.spaceAfter}`);
  if (attrs.indentLeft) parts.push(`margin-left:${attrs.indentLeft}`);
  if (attrs.indentRight) parts.push(`margin-right:${attrs.indentRight}`);
  if (attrs.indentFirst) parts.push(`text-indent:${attrs.indentFirst}`);
  return parts.join(';');
}

/** Diyalog değerlerini satır içi stil yamasına çevirir (boş → null). */
export function paragraphStylePatch(
  properties: ParagraphProperties,
): Record<string, string | null> {
  const patch: Record<string, string | null> = {
    'line-height':
      properties.lineSpacing && properties.lineSpacing !== '1.0'
        ? properties.lineSpacing
        : null,
    'margin-top': properties.spaceBeforeCm
      ? `${cmToPt(properties.spaceBeforeCm)}pt`
      : null,
    'margin-bottom': properties.spaceAfterCm
      ? `${cmToPt(properties.spaceAfterCm)}pt`
      : null,
    'margin-left': properties.leftIndentCm
      ? `${cmToPt(properties.leftIndentCm)}pt`
      : null,
    'margin-right': properties.rightIndentCm
      ? `${cmToPt(properties.rightIndentCm)}pt`
      : null,
    'text-indent': properties.firstLineIndentCm
      ? `${(properties.hanging ? -1 : 1) * cmToPt(properties.firstLineIndentCm)}pt`
      : null,
    'tab-stops': properties.tabStopsCm.trim()
      ? properties.tabStopsCm
          .split(/[\s,]+/)
          .map((value) => Number.parseFloat(value))
          .filter((value) => Number.isFinite(value))
          .map((cm) => `${cmToPt(cm)}pt`)
          .join(' ')
      : null,
  };
  return patch;
}
