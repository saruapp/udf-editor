import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findUnbreakableWords, splitAtJoints } from 'js-udf-tools/browser';

/** Olağan kenar boşluklarında satıra kesin sığan kelime eni (pt). */
const MAX_WORD_WIDTH = 400;
/** Tahmin bu oranda aşılırsa kelime satıra kesin sığmaz. */
const SURELY_LONG = 1.15;
const DEFAULT_SIZE = 12;

/** Yazının tahmini eni, punto başına; gerçek yazı tiplerinden biraz geniş tutulur. */
function estimatedWidth(word: string): number {
  let width = 0;
  for (const letter of word) {
    if (/[mwMW@%—]/.test(letter)) width += 1;
    else if (/\p{Lu}/u.test(letter)) width += 0.75;
    else if (/[iıljtfr.,:;'’!|/\\()[\]-]/.test(letter)) width += 0.38;
    else width += 0.56;
  }
  return width;
}

/** Bölünmez kelime parçası; konumlar paragrafın başına göredir. */
export interface WordPiece {
  from: number;
  to: number;
  /** Ardındaki parçadan ya da sekmeden ayrılmaz. */
  join: boolean;
  /** Satıra sığmayan kelimenin parçası: satır dolunca içinden bölünebilir. */
  long?: boolean;
  /** Boşluktan sonra gelen, satıra sığmayan kelime yeni satırda başlar. */
  start?: boolean;
}

/** Paragraftaki en büyük yazının puntosu; 12'den küçük sayılmaz. */
function largestSize(block: Node): number {
  let largest = DEFAULT_SIZE;
  block.forEach((child) => {
    const mark = child.marks.find((item) => item.type.name === 'textStyle');
    const size = Number.parseFloat(String(mark?.attrs.fontSize ?? ''));
    if (size > largest) largest = size;
  });
  return largest;
}

/**
 * Tarayıcının çizgiden böleceği ama UYAP'ın bölmediği kelimeler
 * (docs/UDF_EDITOR.md §22).
 *
 * Satıra sığmayacak kadar uzun kelime kısa çizgisinden, çizgisi yoksa satırın
 * dolduğu harften bölünür.
 *
 * @param block - Paragraf ya da başlık
 * @param columns - Paragrafın içinde durduğu tablo satırındaki hücre sayısı
 */
export function wordPieces(block: Node, columns = 1): WordPiece[] {
  let text = '';
  const starts: number[] = [];
  block.forEach((child, offset) => {
    starts.push(offset);
    if (child.isText) text += child.text ?? '';
    else {
      const mark =
        child.type.name === 'udfTab'
          ? '\t'
          : child.type.name === 'hardBreak'
            ? '\n'
            : '\uFFFC';
      text += mark.padEnd(child.nodeSize, '\uFFFC');
    }
  });
  const limit = MAX_WORD_WIDTH / largestSize(block) / columns;
  const pieces: WordPiece[] = [];
  for (const word of findUnbreakableWords(text)) {
    const value = text.slice(word.from, word.to);
    const width = estimatedWidth(value);
    const long = width > limit;
    const overflows = width > limit * SURELY_LONG;
    // Kelimenin içindeki biçim değişikliği (yarısı kalın) onu parçalara ayırır.
    const cuts = new Set(starts.filter((start) => start > word.from && start < word.to));
    if (long) {
      let at = word.from;
      for (const part of splitAtJoints(value).slice(0, -1)) cuts.add((at += part.length));
    }
    const edges = [word.from, ...[...cuts].sort((a, b) => a - b), word.to];
    for (let index = 1; index < edges.length; index += 1) {
      pieces.push({
        from: edges[index - 1],
        to: edges[index],
        join:
          index < edges.length - 1
            ? !(overflows && text.slice(edges[index - 1], edges[index]) === '-')
            : word.beforeTab,
        ...(long ? { long } : {}),
        ...(overflows && index === 1 && text[word.from - 1] === ' ' ? { start: true } : {}),
      });
    }
  }
  return pieces;
}

const cache = new WeakMap<Node, { columns: number; pieces: WordPiece[] }>();

function piecesOf(block: Node, columns: number): WordPiece[] {
  let entry = cache.get(block);
  if (!entry || entry.columns !== columns) {
    entry = { columns, pieces: wordPieces(block, columns) };
    cache.set(block, entry);
  }
  return entry.pieces;
}

function decorate(doc: Node): DecorationSet {
  const decorations: Decoration[] = [];
  const visit = (node: Node, position: number, columns: number) => {
    if (node.isTextblock) {
      for (const { from, to, join, long, start } of piecesOf(node, columns)) {
        const names = [long ? '' : 'uyap-word', join ? 'uyap-word-join' : '', start ? 'uyap-word-start' : ''];
        decorations.push(
          Decoration.inline(position + 1 + from, position + 1 + to, {
            class: names.filter(Boolean).join(' '),
          }),
        );
      }
      return;
    }
    const inner =
      node.type.spec.tableRole === 'row' ? columns * node.childCount : columns;
    node.forEach((child, offset) => visit(child, position + 1 + offset, inner));
  };
  doc.forEach((child, offset) => visit(child, offset, 1));
  return DecorationSet.create(doc, decorations);
}

const wordWrapKey = new PluginKey<DecorationSet>('uyapWordWrap');

/**
 * Satırları UYAP Doküman Editörü gibi yalnız boşluktan böler.
 *
 * Yalnız ekrandaki süslemedir; belgeye ve dosyaya bir şey yazılmaz.
 */
export const UyapWordWrap = Extension.create({
  name: 'uyapWordWrap',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: wordWrapKey,
        state: {
          init: (_config, state) => decorate(state.doc),
          apply: (tr, value) => (tr.docChanged ? decorate(tr.doc) : value),
        },
        props: {
          decorations: (state) => wordWrapKey.getState(state),
        },
      }),
    ];
  },
});
