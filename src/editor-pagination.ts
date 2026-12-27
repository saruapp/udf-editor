/**
 * Sayfalama kararları (UyapEditor `paginatePages` için saf yardımcılar).
 *
 * DOM ölçümleri dışarıda alınır; burada yalnız taşma/split ve imleç eşleme
 * kuralları sınanır.
 */

/** Sayfa akışında bölünen paragraf/başlığı tanımak için asgari düğüm biçimi. */
export interface FlowBlockLike {
  type?: { name?: string } | null;
  attrs?: Record<string, unknown> | null;
  nodeSize?: number;
}

/**
 * Sayfa sonunda bölünmüş bir paragrafın **devamı** mı?
 *
 * `paginatePages` bölünen paragrafın ikinci parçasına `continuation: true`
 * işareti koyar (dışa aktarılmaz). Bu işaret, taşma başka bir sayfaya
 * aktarılırken aynı paragrafın parçalarının yeniden birleştirilmesini sağlar
 * (aksi hâlde her satır ayrı paragraf/sayfa olur).
 */
export function isContinuationBlock(node: FlowBlockLike | null | undefined): boolean {
  if (!node || !node.type || !node.attrs) return false;
  const name = node.type.name;
  return (name === 'paragraph' || name === 'heading') && node.attrs.continuation === true;
}

/**
 * Taşınan bloklar ile sonraki sayfanın ilk gövde bloğu birleştirilmeli mi?
 *
 * Yalnız taşınan son blok ve hedefin ilk gövde bloğu ikisi de bölünmüş
 * paragraf devamıysa birleştirme yapılır; dönen değer taşınan blokların
 * toplam `nodeSize`'ıdır (birleştirme sınırının taşınan başlangıca göre
 * uzaklığı).
 */
export function continuationJoinOffset(
  moving: readonly FlowBlockLike[],
  nextFirstBody: FlowBlockLike | null | undefined,
): number | null {
  if (moving.length === 0) return null;
  const lastMoved = moving[moving.length - 1];
  if (!isContinuationBlock(lastMoved) || !isContinuationBlock(nextFirstBody)) return null;
  let size = 0;
  for (const node of moving) size += node.nodeSize ?? 0;
  return size;
}

/**
 * Sayfadaki bir çocuk bloğun ölçümü (sayfa içi sıralı).
 */
export interface PaginationChild {
  /** Düğüm türü adı (`documentHeader`, `documentFooter`, `paragraph`, `table`…). */
  type: string;
  top: number;
  bottom: number;
  height: number;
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

/** Sayfanın gövde altındaki boş alan ölçüsü (görsel px). */
export interface PageFreeSpace {
  /** İlk gövde bloğunun indeksi (üstbilgi varsa 1). */
  firstBody: number;
  /** Son gövde bloğunun indeksi; gövde yoksa `null`. */
  lastBodyIndex: number | null;
  /** Altbilgi indeksi; yoksa çocuk sayısı. */
  footerIndex: number;
  /** Gövde için üst sınır (altbilgi yüksekliği düşülmüş alt kenar). */
  limit: number;
  /** Son gövde bloğunun altında kalan boşluk; negatifse taşma var. */
  free: number;
}

/**
 * Sayfanın gövde altındaki boş alanını hesaplar (yukarı reflow için).
 *
 * `children` ölçümleri `paginationOverflow` ile aynıdır (alt margin dahil).
 * Üstbilgi/altbilgi gövde sayılmaz; gövde yoksa üstbilgi altından (veya içerik
 * üstünden) alt sınıra kalan boşluk döner.
 */
export function findPageFreeSpace(
  children: readonly PaginationChild[],
  contentTop: number,
  contentBottom: number,
): PageFreeSpace {
  if (children.length === 0) {
    return {
      firstBody: 0,
      lastBodyIndex: null,
      footerIndex: 0,
      limit: contentBottom,
      free: contentBottom - contentTop,
    };
  }
  const last = children[children.length - 1];
  const footerIndex = last.type === 'documentFooter' ? children.length - 1 : children.length;
  const footerHeight = footerIndex < children.length ? last.height : 0;
  const limit = contentBottom - footerHeight;
  const firstBody = children[0].type === 'documentHeader' ? 1 : 0;
  if (footerIndex - 1 < firstBody) {
    const startBottom = firstBody > 0 ? children[0].bottom : contentTop;
    return {
      firstBody,
      lastBodyIndex: null,
      footerIndex,
      limit,
      free: limit - startBottom,
    };
  }
  const lastBodyIndex = footerIndex - 1;
  return {
    firstBody,
    lastBodyIndex,
    footerIndex,
    limit,
    free: limit - children[lastBodyIndex].bottom,
  };
}

/**
 * Önceki sayfaya çekilecek paragraf/başlık için gereken en az boşluk.
 *
 * Çok satırlı paragrafta en az bir satır (+ margin'ler) sığmalı; tek satırlı
 * paragrafta tüm satır sığmalı — aksi hâlde paragraf aşağı-yukarı salınır
 * (çekilir, taşma pass'i bölmeden geri atar).
 */
export function paragraphPullThreshold(
  blockHeight: number,
  firstLineHeight: number,
  marginTop: number,
  marginBottom: number,
): number | null {
  if (!(blockHeight > 0) || !(firstLineHeight > 0)) return null;
  return marginTop + marginBottom + Math.min(blockHeight, firstLineHeight);
}

export function canPullParagraphUp(
  free: number,
  blockHeight: number,
  firstLineHeight: number,
  marginTop: number,
  marginBottom: number,
  tolerance = 1,
): boolean {
  const needed = paragraphPullThreshold(
    blockHeight,
    firstLineHeight,
    marginTop,
    marginBottom,
  );
  return needed !== null && free + tolerance >= needed;
}

/**
 * Sayfa sonunda bölünmüş paragrafın devamı önceki sayfaya birleştirilebilir mi?
 *
 * Devam parçası önceki sayfanın son paragrafına eklendiğinde en az bir satır
 * sığmalı (boşluk satır yüksekliğine yetmeli); fazlası taşma pass'inde yeniden
 * bölünür. `free` son gövde bloğunun margin'i dahil altından sınıra kalan
 * boşluktur; birleştirmede paragrafın kendi alt margin'i korunduğundan
 * karşılaştırma doğrudan satır yüksekliğiyledir.
 */
export function canJoinContinuationUp(
  free: number,
  lineHeight: number,
  tolerance = 1,
): boolean {
  return lineHeight > 0 && free + tolerance >= lineHeight;
}

/** Taşınan blok sayfanın son gövde paragrafına/başlığına birleştirilmeli mi? */
export function shouldJoinPulledBlock(
  moved: FlowBlockLike | null | undefined,
  lastBody: FlowBlockLike | null | undefined,
): boolean {
  if (!moved || !moved.type || !lastBody || !lastBody.type) return false;
  if (!isContinuationBlock(moved)) return false;
  const movedName = moved.type.name;
  const last = lastBody.type.name;
  return (
    (movedName === 'paragraph' || movedName === 'heading') &&
    movedName === last
  );
}

/** Bölünemeyen blok (tablo/resim/liste) önceki sayfaya bütün olarak sığar mı? */
export function wholeBlockFits(
  free: number,
  blockFootprint: number,
  tolerance = 1,
): boolean {
  return blockFootprint > 0 && free + tolerance >= blockFootprint;
}

export interface PaginationSplit {
  /** Taşınacak ilk gövde bloğunun sayfa içi indeksi. */
  splitIndex: number;
  /** Taşınmayacak ilk çocuk (altbilgi) indeksi; yoksa çocuk sayısı. */
  endIndex: number;
  /** Gövde için kullanılabilir alt sınır (altbilgi yüksekliği düşülmüş). */
  limit: number;
}

export interface PaginationOverflow {
  /** Taşan ilk gövde bloğunun sayfa içi indeksi. */
  overflowIndex: number;
  /** İlk gövde bloğunun indeksi (üstbilgi varsa 1). */
  firstBody: number;
  /** Taşınmayacak ilk çocuk (altbilgi) indeksi; yoksa çocuk sayısı. */
  endIndex: number;
  /** Gövde için kullanılabilir alt sınır. */
  limit: number;
}

/**
 * Sayfada taşan ilk gövde bloğunu bulur (üstbilgi/altbilgi hariç).
 *
 * İlk gövde bloğu da taşıyorsa döner (`overflowIndex === firstBody`):
 * çağıran katman paragraf/başlıksa satır bazlı bölmeyi deneyebilir; blok
 * bütün olarak taşınamazsa boş sayfa açılmaması için yok sayılır.
 */
export function findPaginationOverflow(
  children: PaginationChild[],
  contentBottom: number,
  tolerance = 1,
): PaginationOverflow | null {
  if (children.length === 0) return null;

  const last = children[children.length - 1];
  const footerIndex = last.type === 'documentFooter' ? children.length - 1 : children.length;
  const footerHeight = footerIndex < children.length ? last.height : 0;
  const limit = contentBottom - footerHeight;

  const firstBody = children[0].type === 'documentHeader' ? 1 : 0;
  for (let index = firstBody; index < footerIndex; index += 1) {
    if (children[index].bottom > limit + tolerance) {
      return { overflowIndex: index, firstBody, endIndex: footerIndex, limit };
    }
  }
  return null;
}

/**
 * Sayfada taşan ilk gövde bloğunu bölecek indeksi bulur.
 *
 * - `documentHeader` ve `documentFooter` taşma adayı **değildir**; yalnız gövde
 *   blokları taşınır.
 * - Kullanılabilir yükseklikten altbilginin yüksekliği düşülür (ölçüm sınırı
 *   altbilginin üst kenarına denk gelir).
 * - İlk gövde bloğu tek başına taşıyorsa `null` (boş gövde sayfası açılmaz).
 */
/**
 * Sonraki sayfaya taşınacak blokların ilk indeksi (yoksa `null`).
 *
 * Taşan blok ilk gövde bloğuysa (ör. tek başına sayfaya sığmayan tam sayfa
 * resim/atomik blok) onu yerinde bırakıp **ardındaki** blokları taşırız;
 * aksi hâlde taşan blok ve ardındaki tüm gövde blokları taşınır.
 */
export function paginationMoveStart(overflow: PaginationOverflow): number | null {
  const start =
    overflow.overflowIndex <= overflow.firstBody ? overflow.firstBody + 1 : overflow.overflowIndex;
  return start < overflow.endIndex ? start : null;
}

export function findPaginationSplit(
  children: PaginationChild[],
  contentBottom: number,
  tolerance = 1,
): PaginationSplit | null {
  const overflow = findPaginationOverflow(children, contentBottom, tolerance);
  if (!overflow || overflow.overflowIndex <= overflow.firstBody) return null;
  return {
    splitIndex: overflow.overflowIndex,
    endIndex: overflow.endIndex,
    limit: overflow.limit,
  };
}

/**
 * Taşınan içerikteki imlecin yeni sayfadaki karşılığı.
 *
 * `movedStart`: taşınan ilk bloğun eski sayfadaki belge konumu;
 * `movedEnd`: taşınmayan içeriğin (altbilgi/sayfa sonu) başladığı konum;
 * `newPageContentStart`: yeni sayfanın ilk çocuğunun belge konumu.
 *
 * İmleç taşınan blokların dışındaysa `null` (yerinde kalır).
 */
export function movedCursorPosition(
  selectionFrom: number,
  movedStart: number,
  movedEnd: number,
  newPageContentStart: number,
): number | null {
  if (selectionFrom < movedStart || selectionFrom >= movedEnd) return null;
  return newPageContentStart + (selectionFrom - movedStart);
}
