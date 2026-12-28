/**
 * Sayfalama kuralları (`editor-paginate.ts` için saf yardımcılar).
 */

/** Sayfa gövdesinin sınırları (görsel px). */
export interface PageLimits {
  top: number;
  /** Satırın altı buraya kadar inebilir. */
  rows: number;
  /** Altındaki boşluk taşan tek satırlık paragrafın sınırı (`singleLineFits`). */
  whole: number;
  /** Bir puntonun ekrandaki boyu. */
  pt: number;
}

/**
 * UYAP kâğıdın boyunu ve kenar boşluklarını ayrı ayrı aşağı yuvarlar; 70,875 pt
 * boşluklu dikey A4'te gövdeye 841 - 70 - 70 = 701 pt satır koyar
 * (docs/UDF_EDITOR.md §23).
 *
 * @param paper - Kâğıdın üst ve alt kenarı
 * @param body - Gövdenin üstü ve altı: kenar boşluğu ya da oraya sığmayan üst/alt bilgi
 * @param pt - Bir puntonun ekrandaki boyu
 */
export function pageLimits(
  paper: { top: number; bottom: number },
  body: { top: number; bottom: number },
  pt: number,
): PageLimits {
  // Ölçülerdeki kayan nokta artığı tam sayıyı bir eksik göstermesin.
  const whole = (size: number) => Math.floor(size / pt + 0.05);
  const height =
    whole(paper.bottom - paper.top) -
    whole(body.top - paper.top) -
    whole(paper.bottom - body.bottom);
  return {
    top: body.top,
    rows: body.top + height * pt,
    whole: body.top + (height - 1) * pt,
    pt,
  };
}

/**
 * Tarayıcı satır yüksekliğini 1/64 px'e yuvarlar, elli satırda yarım piksel
 * birikir. Karşılaştırmalar bu payı bırakır; yukarı çekerken pay daha azdır ki
 * çekilen satır yeniden aşağı inmesin.
 */
const SLACK_PT = 0.35;
const PULL_SLACK_PT = 0.2;

/** Altı `bottom` olan satır sayfaya sığar mı? */
export function lineFits(bottom: number, limits: PageLimits, pulling = false): boolean {
  return bottom <= limits.rows + (pulling ? PULL_SLACK_PT : SLACK_PT) * limits.pt;
}

/**
 * Tek satırlık paragraf sayfada kalır mı?
 *
 * UYAP burada satıra değil paragrafa bakar. Yazı sığsa da altındaki boşluk
 * taşıyorsa paragraf sonraki sayfaya geçer; ama boşluk satır yüksekliği kadar
 * ya da daha çok taşıyorsa geçmez ve yazı alt kenar boşluğuna iner. Bu ikinci
 * durum UYAP'ın kendi hesabından çıkar, sayfalar tutsun diye aynen uygulanır.
 */
export function singleLineFits(
  line: { top: number; bottom: number; below: number },
  limits: PageLimits,
  pulling = false,
): boolean {
  const slack = (pulling ? PULL_SLACK_PT : SLACK_PT) * limits.pt;
  const nearly = 0.6 * limits.pt;
  return (
    line.bottom <= limits.whole + slack ||
    line.bottom + line.below <= limits.rows + slack ||
    (line.top <= limits.rows - nearly && line.top + line.below >= limits.rows - nearly)
  );
}

const COMBINING_MARK = /\p{M}/u;
const JOIN_CONTROL = /[\u200C\u200D\uFE0E\uFE0F\u{E0100}-\u{E01EF}]/u;

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/** `index`'ten önceki Unicode kod noktasının başlangıç indeksi. */
function prevCodePointStart(text: string, index: number): number {
  if (index <= 0) return 0;
  const low = text.charCodeAt(index - 1);
  if (isLowSurrogate(low) && index >= 2 && isHighSurrogate(text.charCodeAt(index - 2))) {
    return index - 2;
  }
  return index - 1;
}

/**
 * Metin bölme indeksini grapheme sınırına indirger.
 *
 * `findParagraphSplitPosition` satır taşmasında ilk taşan karakterin önünden
 * bölmek ister; ancak UTF-16 vekil çiftinin (emoji) ortasından, birleşik
 * işaretten (combining mark) veya ZWJ emoji zincirinden bölmek metni bozar.
 * Bu yardımcı, indeksi güvenli küme başına geri çeker.
 */
export function snapTextSplitIndex(text: string, index: number): number {
  let i = Math.max(0, Math.min(text.length, index));
  if (i <= 0 || i >= text.length) return i;
  // Vekil çiftinin low surrogate'ının önünden bölme: çiftin başına dön.
  if (isLowSurrogate(text.charCodeAt(i)) && isHighSurrogate(text.charCodeAt(i - 1))) {
    i -= 1;
  }
  while (i > 0) {
    const code = text.codePointAt(i);
    if (code === undefined) break;
    const ch = String.fromCodePoint(code);
    if (COMBINING_MARK.test(ch) || JOIN_CONTROL.test(ch)) {
      i = prevCodePointStart(text, i);
      continue;
    }
    const prevStart = prevCodePointStart(text, i);
    if (text.codePointAt(prevStart) === 0x200d) {
      // ZWJ ile bağlı emoji zinciri bölünmez.
      i = prevCodePointStart(text, prevStart);
      continue;
    }
    break;
  }
  return i;
}
