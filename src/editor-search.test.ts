import { describe, expect, it } from 'vitest';
import { collectTextRuns, findMatches } from './editor-search';

/** Basit ProseMirror-benzeri doc: metin düğümleri verilen konumlarda. */
function fakeDoc(parts: Array<{ text: string; pos: number }>) {
  return {
    descendants: (callback: (node: any, pos: number) => boolean | void) => {
      for (const part of parts) {
        callback({ isText: true, text: part.text }, part.pos);
      }
    },
  };
}

describe('findMatches', () => {
  it('çok parçalı metinde eşleşmeyi bulur', () => {
    const runs = collectTextRuns(
      fakeDoc([
        { text: 'Merha', pos: 1 },
        { text: 'ba dünya', pos: 7 },
      ]),
    );
    expect(findMatches(runs, 'Merhaba')).toEqual([{ from: 1, to: 9 }]);
  });

  it('Türkçe büyük/küçük harf duyarsız arar (İSTANBUL ~ istanbul)', () => {
    const runs = collectTextRuns(fakeDoc([{ text: 'İSTANBUL davası', pos: 2 }]));
    expect(findMatches(runs, 'istanbul')).toEqual([{ from: 2, to: 10 }]);
    expect(findMatches(runs, 'İSTANBUL', { caseSensitive: true })).toEqual([
      { from: 2, to: 10 },
    ]);
    expect(findMatches(runs, 'istanbul', { caseSensitive: true })).toEqual([]);
  });

  it('tam sözcük seçeneği alt sözcükleri dışlar', () => {
    const runs = collectTextRuns(
      fakeDoc([{ text: 'dosya dosyalar dosya', pos: 0 }]),
    );
    expect(findMatches(runs, 'dosya', { wholeWord: true })).toHaveLength(2);
  });

  it('boş sorgu sonuç döndürmez', () => {
    const runs = collectTextRuns(fakeDoc([{ text: 'abc', pos: 0 }]));
    expect(findMatches(runs, '')).toEqual([]);
  });
});
