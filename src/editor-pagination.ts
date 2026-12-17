/**
 * Sayfalama kararları (UyapEditor `paginatePages` için saf yardımcılar).
 *
 * DOM ölçümleri dışarıda alınır; burada yalnız taşma/split ve imleç eşleme
 * kuralları sınanır.
 */

/** Sayfadaki bir çocuk bloğun ölçümü (sayfa içi sıralı). */
export interface PaginationChild {
  /** Düğüm türü adı (`documentHeader`, `documentFooter`, `paragraph`, `table`…). */
  type: string;
  top: number;
  bottom: number;
  height: number;
}

export interface PaginationSplit {
  /** Taşınacak ilk gövde bloğunun sayfa içi indeksi. */
  splitIndex: number;
  /** Taşınmayacak ilk çocuk (altbilgi) indeksi; yoksa çocuk sayısı. */
  endIndex: number;
  /** Gövde için kullanılabilir alt sınır (altbilgi yüksekliği düşülmüş). */
  limit: number;
}

/**
 * Sayfada taşan ilk gövde bloğunu bulur.
 *
 * - `documentHeader` ve `documentFooter` taşma adayı **değildir**; yalnız gövde
 *   blokları taşınır.
 * - Kullanılabilir yükseklikten altbilginin yüksekliği düşülür (ölçüm sınırı
 *   altbilginin üst kenarına denk gelir).
 * - Taşma yoksa ya da yalnız ilk gövde bloğu taşıyorsa `null` (boş gövde
 *   sayfası açılmaz).
 */
export function findPaginationSplit(
  children: PaginationChild[],
  contentBottom: number,
  tolerance = 1,
): PaginationSplit | null {
  if (children.length === 0) return null;

  const last = children[children.length - 1];
  const footerIndex = last.type === 'documentFooter' ? children.length - 1 : children.length;
  const footerHeight = footerIndex < children.length ? last.height : 0;
  const limit = contentBottom - footerHeight;

  const firstBody = children[0].type === 'documentHeader' ? 1 : 0;
  let overflowIndex = -1;
  for (let index = firstBody; index < footerIndex; index += 1) {
    if (children[index].bottom > limit + tolerance) {
      overflowIndex = index;
      break;
    }
  }
  if (overflowIndex === -1) return null;
  // İlk gövde bloğu tek başına taşıyorsa bölünemez; boş sayfa oluşmaz.
  if (overflowIndex <= firstBody) return null;

  return { splitIndex: overflowIndex, endIndex: footerIndex, limit };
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
