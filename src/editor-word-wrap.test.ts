import { describe, expect, it } from 'vitest';
import { Schema } from '@tiptap/pm/model';
import { wordPieces } from './editor-word-wrap';

// docs/UDF_EDITOR.md §22: UYAP satırı yalnız boşluktan böler.
const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'inline*' },
    text: { group: 'inline' },
    udfTab: { group: 'inline', inline: true },
    hardBreak: { group: 'inline', inline: true },
  },
  marks: { bold: {}, textStyle: { attrs: { fontSize: { default: null } } } },
});
const text = (value: string, ...marks: string[]) =>
  schema.text(value, marks.map((name) => schema.mark(name)));
const block = (...children: ReturnType<typeof text>[]) => schema.node('paragraph', null, children);

describe('wordPieces', () => {
  it('çizgili kelimeyi tek parça tutar', () => {
    expect(wordPieces(block(text('bir işçi-işveren geldi')))).toEqual([
      { from: 4, to: 16, join: false },
    ]);
  });

  it('yarısı kalın kelimenin parçalarını birbirine bağlar', () => {
    expect(wordPieces(block(text('işçi-', 'bold'), text('işveren geldi')))).toEqual([
      { from: 0, to: 5, join: true },
      { from: 5, to: 12, join: false },
    ]);
  });

  it('sekmeden önceki kelimeyi sekmesinden ayırmaz', () => {
    expect(wordPieces(block(text('Ad'), schema.node('udfTab'), text('Ali')))).toEqual([
      { from: 0, to: 2, join: true },
    ]);
  });

  it('satıra sığmayacak kelimeyi yalnız kısa çizgiden böler', () => {
    const pieces = wordPieces(block(text('uzun-'.repeat(20))));
    expect(pieces.slice(0, 2)).toEqual([
      { from: 0, to: 4, join: true, long: true },
      { from: 4, to: 5, join: false, long: true },
    ]);
    expect(pieces[pieces.length - 1]).toEqual({ from: 99, to: 100, join: false, long: true });
    const [, slash] = wordPieces(block(text('uzun/'.repeat(20))));
    expect(slash).toEqual({ from: 4, to: 5, join: true, long: true });
  });

  it('hücrede sınır daralır', () => {
    const address = block(text('Yenimahalle/Ankara/Türkiye'));
    expect(wordPieces(address)).toHaveLength(1);
    expect(wordPieces(address, 4)).toHaveLength(5);
  });
});
