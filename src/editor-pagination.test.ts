import { describe, expect, it } from 'vitest';
import {
  continuationJoinOffset,
  findPaginationOverflow,
  findPaginationSplit,
  isContinuationBlock,
  movedCursorPosition,
  paginationMoveStart,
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
