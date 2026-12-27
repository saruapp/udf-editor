import { describe, expect, it } from 'vitest';
import {
  canJoinContinuationUp,
  canPullParagraphUp,
  continuationJoinOffset,
  findPageFreeSpace,
  findPaginationOverflow,
  findPaginationSplit,
  isContinuationBlock,
  movedCursorPosition,
  paginationMoveStart,
  paragraphPullThreshold,
  shouldJoinPulledBlock,
  snapTextSplitIndex,
  wholeBlockFits,
  type FlowBlockLike,
  type PaginationChild,
} from './editor-pagination';

const block = (type: string, top: number, height: number): PaginationChild => ({
  type,
  top,
  bottom: top + height,
  height,
});

describe('findPaginationSplit', () => {
  it('üstbilgi ve altbilgi taşma adayı değildir (boş sayfa açılmaz)', () => {
    // Altbilgi sayfanın dışına taşmış görünse bile gövde blokları sığıyorsa bölünmez.
    const children = [
      block('documentHeader', 0, 50),
      block('paragraph', 60, 100),
      block('documentFooter', 610, 60),
    ];
    expect(findPaginationSplit(children, 600)).toBeNull();
  });

  it('altbilgi yüksekliğini kullanılabilir yükseklikten düşer', () => {
    // contentBottom 600, altbilgi 60 → gövde sınırı 540.
    // Tablo 590'da bitiyor: sayfa sınırına sığıyor ama altbilginin üst kenarını geçiyor.
    const children = [
      block('documentHeader', 0, 40),
      block('paragraph', 50, 100),
      block('table', 160, 430),
      block('documentFooter', 610, 60),
    ];
    expect(findPaginationSplit(children, 600)).toEqual({
      splitIndex: 2,
      endIndex: 3,
      limit: 540,
    });
  });

  it('altbilgi yoksa tüm sayfa yüksekliği gövdeye kalır', () => {
    const children = [block('paragraph', 0, 100), block('paragraph', 100, 520)];
    expect(findPaginationSplit(children, 600)).toEqual({
      splitIndex: 1,
      endIndex: 2,
      limit: 600,
    });
  });

  it('ilk gövde bloğu tek başına taşıyorsa bölmez', () => {
    const children = [
      block('documentHeader', 0, 40),
      block('table', 50, 700),
      block('documentFooter', 760, 40),
    ];
    expect(findPaginationSplit(children, 600)).toBeNull();
  });

  it('taşma yoksa null döner', () => {
    const children = [
      block('documentHeader', 0, 40),
      block('paragraph', 50, 100),
      block('documentFooter', 540, 60),
    ];
    expect(findPaginationSplit(children, 600)).toBeNull();
  });
});

describe('paginationMoveStart', () => {
  const overflow = (overflowIndex: number, firstBody: number, endIndex: number) => ({
    overflowIndex,
    firstBody,
    endIndex,
    limit: 600,
  });

  it('normal taşmada taşan bloktan başlar', () => {
    expect(paginationMoveStart(overflow(2, 1, 3))).toBe(2);
  });

  it('ilk gövde bloğu tek başına taşıyorsa ardındaki blokları taşır', () => {
    // Tam sayfa resim (ilk gövde) yerinde kalır; sonraki paragraf taşınır.
    expect(paginationMoveStart(overflow(1, 1, 3))).toBe(2);
  });

  it('ilk gövde tek başına taşıyor ve ardında blok yoksa taşınamaz', () => {
    expect(paginationMoveStart(overflow(1, 1, 2))).toBeNull();
  });
});

describe('findPaginationOverflow', () => {
  it('ilk gövde bloğu da taşıyorsa satır bölme için taşmayı döner', () => {
    const children = [
      block('documentHeader', 0, 40),
      block('paragraph', 50, 700),
      block('documentFooter', 760, 40),
    ];
    expect(findPaginationOverflow(children, 600)).toEqual({
      overflowIndex: 1,
      firstBody: 1,
      endIndex: 2,
      limit: 560,
    });
  });

  it('taşan gövde bloğunu ve limiti döner', () => {
    const children = [
      block('documentHeader', 0, 40),
      block('paragraph', 50, 100),
      block('table', 160, 430),
      block('documentFooter', 610, 60),
    ];
    expect(findPaginationOverflow(children, 600)).toEqual({
      overflowIndex: 2,
      firstBody: 1,
      endIndex: 3,
      limit: 540,
    });
  });

  it('taşma yoksa null döner', () => {
    expect(findPaginationOverflow([block('paragraph', 0, 100)], 600)).toBeNull();
    expect(findPaginationOverflow([], 600)).toBeNull();
  });

  it('üstbilgi/altbilgi taşması gövde taşması sayılmaz', () => {
    const children = [
      block('documentHeader', 0, 50),
      block('paragraph', 60, 100),
      block('documentFooter', 610, 60),
    ];
    expect(findPaginationOverflow(children, 600)).toBeNull();
  });
});

describe('movedCursorPosition', () => {
  it('taşınan blok içindeki imleci aynı göreli konuma taşır', () => {
    // Eski sayfada taşınan blok 200'de başlıyor, imleç 213'te (blok içi +13).
    // Yeni sayfanın içeriği 900'de başlıyor → 913.
    expect(movedCursorPosition(213, 200, 300, 900)).toBe(913);
  });

  it('taşınan blokların dışındaki imlece dokunmaz', () => {
    expect(movedCursorPosition(150, 200, 300, 900)).toBeNull();
    // Altbilgi/taşınmayan kısımda başlayan konum:
    expect(movedCursorPosition(300, 200, 300, 900)).toBeNull();
    expect(movedCursorPosition(350, 200, 300, 900)).toBeNull();
  });
});

describe('continuation (sayfa sonunda bölünen paragraf parçaları)', () => {
  const node = (
    name: string,
    attrs: Record<string, unknown> = {},
    nodeSize = 10,
  ): FlowBlockLike => ({ type: { name }, attrs, nodeSize });

  it('yalnız paragraph/heading ve continuation=true devam sayılır', () => {
    expect(isContinuationBlock(node('paragraph', { continuation: true }))).toBe(true);
    expect(isContinuationBlock(node('heading', { continuation: true }))).toBe(true);
    expect(isContinuationBlock(node('paragraph', {}))).toBe(false);
    expect(isContinuationBlock(node('table', { continuation: true }))).toBe(false);
    expect(isContinuationBlock(null)).toBe(false);
  });

  it('taşınan son blok ve hedefin ilk gövde bloğu devamsa birleştirme uzaklığı verir', () => {
    const moving = [
      node('paragraph', { continuation: true }, 12),
      node('paragraph', { continuation: true }, 18),
    ];
    expect(continuationJoinOffset(moving, node('paragraph', { continuation: true }))).toBe(30);
  });

  it('hedef blok devam değilse veya taşınan son blok devam değilse birleştirmez', () => {
    const moving = [node('paragraph', { continuation: true }, 12)];
    expect(continuationJoinOffset(moving, node('paragraph', {}))).toBeNull();
    expect(continuationJoinOffset(moving, null)).toBeNull();
    const normalLast = [node('paragraph', { continuation: true }, 12), node('paragraph', {}, 8)];
    expect(
      continuationJoinOffset(normalLast, node('paragraph', { continuation: true })),
    ).toBeNull();
    expect(continuationJoinOffset([], node('paragraph', { continuation: true }))).toBeNull();
  });
});

describe('snapTextSplitIndex (grapheme sınırı)', () => {
  it('düz ASCII metinde indeksi değiştirmez', () => {
    expect(snapTextSplitIndex('Merhaba', 3)).toBe(3);
    expect(snapTextSplitIndex('Merhaba', 0)).toBe(0);
    expect(snapTextSplitIndex('Merhaba', 7)).toBe(7);
  });

  it('emoji vekil çiftinin ortasından bölmez (çiftin başına döner)', () => {
    // 'a😀b': a=0, 😀=1..2 (high=1, low=2), b=3
    const text = 'a😀b';
    expect(snapTextSplitIndex(text, 2)).toBe(1);
    expect(snapTextSplitIndex(text, 3)).toBe(3);
    expect(snapTextSplitIndex(text, 1)).toBe(1);
  });

  it('birleşik işareti taban karakterinden ayırmaz', () => {
    // 'e\u0301x': e=0, birleşik işaret=1, x=2
    expect(snapTextSplitIndex('e\u0301x', 1)).toBe(0);
    expect(snapTextSplitIndex('e\u0301x', 2)).toBe(2);
  });

  it('varyasyon seçicisi ve ZWJ emoji zincirini bölmez', () => {
    expect(snapTextSplitIndex('a\u2764\uFE0Fb', 2)).toBe(1); // kalp + VS16
    // '👨\u200D👩\u200D👧x': aile zinciri 0..7, x=8
    const family = '👨\u200D👩\u200D👧x';
    expect(snapTextSplitIndex(family, 3)).toBe(0);
    expect(snapTextSplitIndex(family, 8)).toBe(8);
  });
});

describe('findPageFreeSpace (yukarı reflow boş alanı)', () => {
  it('son gövde bloğunun alt margin dahil altından sınıra kalan boşluğu verir', () => {
    const children = [
      block('documentHeader', 0, 40),
      block('paragraph', 50, 100),
      block('paragraph', 150, 200),
      block('documentFooter', 610, 60),
    ];
    // contentBottom 600 - footer 60 = 540; son gövde altı 350 → 190.
    expect(findPageFreeSpace(children, 50, 600)).toEqual({
      firstBody: 1,
      lastBodyIndex: 2,
      footerIndex: 3,
      limit: 540,
      free: 190,
    });
  });

  it('taşmada negatif boşluk döner', () => {
    const children = [block('paragraph', 0, 700)];
    expect(findPageFreeSpace(children, 0, 600).free).toBe(-100);
  });

  it('gövde yoksa üstbilgi altından (üstbilgi yoksa içerik üstünden) boşluk hesaplar', () => {
    const onlyHeader = [block('documentHeader', 0, 40), block('documentFooter', 610, 60)];
    expect(findPageFreeSpace(onlyHeader, 0, 600).free).toBe(500);
    expect(findPageFreeSpace([], 10, 600).free).toBe(590);
  });
});

describe('yukarı çekme eşikleri', () => {
  it('çok satırlı paragrafta ilk satır + margin yeterli olur (tam blok gerekmez)', () => {
    // 3 satırlık paragraf: blok 90px, ilk satır 30px, margin 0 → eşik 30.
    expect(paragraphPullThreshold(90, 30, 0, 0)).toBe(30);
    expect(canPullParagraphUp(30, 90, 30, 0, 0)).toBe(true);
    expect(canPullParagraphUp(20, 90, 30, 0, 0)).toBe(false);
  });

  it('tek satırlı paragrafta tüm satır (+ margin) sığmalı (salınım olmaz)', () => {
    // Blok yüksekliği = ilk satır (30), margin'ler 5+5 → eşik 40.
    expect(canPullParagraphUp(30, 30, 30, 5, 5)).toBe(false);
    expect(canPullParagraphUp(40, 30, 30, 5, 5)).toBe(true);
  });

  it('geçersiz ölçülerde eşik yoktur', () => {
    expect(paragraphPullThreshold(0, 30, 0, 0)).toBeNull();
    expect(paragraphPullThreshold(30, 0, 0, 0)).toBeNull();
    expect(canPullParagraphUp(100, 30, 0, 0, 0)).toBe(false);
  });

  it('devam paragrafı birleştirmesi boşluk satır yüksekliğine yetince yapılır', () => {
    expect(canJoinContinuationUp(16, 16)).toBe(true);
    expect(canJoinContinuationUp(14, 16)).toBe(false);
    expect(canJoinContinuationUp(100, 0)).toBe(false);
  });

  it('devam bloğu yalnız aynı tür paragraf/başlıkla birleştirilir', () => {
    const p = (attrs: Record<string, unknown> = {}) =>
      ({ type: { name: 'paragraph' }, attrs }) as FlowBlockLike;
    const h = (attrs: Record<string, unknown> = {}) =>
      ({ type: { name: 'heading' }, attrs }) as FlowBlockLike;
    expect(shouldJoinPulledBlock(p({ continuation: true }), p())).toBe(true);
    expect(shouldJoinPulledBlock(h({ continuation: true }), h())).toBe(true);
    expect(shouldJoinPulledBlock(p({ continuation: true }), h())).toBe(false);
    expect(shouldJoinPulledBlock(p(), p())).toBe(false);
    expect(shouldJoinPulledBlock(p({ continuation: true }), null)).toBe(false);
  });

  it('blok (tablo/resim/liste) yalnızca tamamen sığıyorsa çekilir', () => {
    expect(wholeBlockFits(100, 100)).toBe(true);
    expect(wholeBlockFits(98, 100)).toBe(false);
    expect(wholeBlockFits(100, 0)).toBe(false);
  });
});
