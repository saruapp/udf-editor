/**
 * Editör içi arama/değiştirme yardımcıları (saf fonksiyonlar).
 *
 * Metin, blok sınırlarından bağımsız tek bir havuz olarak aranır; eşleşmeler
 * ProseMirror doküman konumlarına çevrilir. Türkçe `i/İ/ı/I` katlaması
 * `caseSensitive=false` iken uygulanır.
 */
import { foldTurkish } from './editor-textcase';

export interface SearchMatch {
  from: number;
  to: number;
}

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

interface TextRun {
  pos: number;
  text: string;
  boundary?: boolean;
}

/** Dokümanı metin + konum parçalarına ayırır. */
export function collectTextRuns(doc: {
  descendants: (
    callback: (node: { isText: boolean; text?: string; type?: { name: string } }, pos: number) => boolean | void,
  ) => void;
}): TextRun[] {
  const runs: TextRun[] = [];
  doc.descendants((node, pos) => {
    if (node.type?.name === 'protectedText' || node.type?.name === 'inlineField') {
      runs.push({ pos, text: '', boundary: true });
      return false;
    }
    if (node.isText && typeof node.text === 'string') {
      runs.push({ pos, text: node.text });
    }
    return true;
  });
  return runs;
}

function isWordChar(char: string | undefined): boolean {
  return Boolean(char && /[\p{L}\p{N}_]/u.test(char));
}

/**
 * Eşleşmeleri bulur.
 *
 * @param runs - `collectTextRuns` çıktısı (konum + metin parçaları)
 * @param query - aranan metin (boşsa sonuç yok)
 * @param options - büyük/küçük harf ve tam sözcük
 */
export function findMatches(
  runs: TextRun[],
  query: string,
  options: SearchOptions = {},
): SearchMatch[] {
  if (!query) return [];
  // Matches may span normal formatting runs, but must never jump across an atom.
  const matches: SearchMatch[] = [];
  let group: TextRun[] = [];
  for (const run of runs) {
    if (run.boundary) {
      matches.push(...findRunMatches(group, query, options));
      group = [];
    } else group.push(run);
  }
  return matches.concat(findRunMatches(group, query, options));
}

function findRunMatches(runs: TextRun[], query: string, options: SearchOptions): SearchMatch[] {
  const haystack = runs.map((run) => run.text).join('');
  // Konum haritası: havuzdaki her karakterin doküman konumu.
  const positions: number[] = [];
  for (const run of runs) {
    for (let index = 0; index < run.text.length; index += 1) {
      positions.push(run.pos + index);
    }
  }

  const normalized = options.caseSensitive ? haystack : foldTurkish(haystack);
  const needle = options.caseSensitive ? query : foldTurkish(query);
  const matches: SearchMatch[] = [];
  let cursor = 0;
  while (cursor <= normalized.length - needle.length) {
    const index = normalized.indexOf(needle, cursor);
    if (index === -1) break;
    const end = index + needle.length;
    const wholeOk =
      !options.wholeWord ||
      (!isWordChar(haystack[index - 1]) && !isWordChar(haystack[end]));
    if (wholeOk) {
      matches.push({ from: positions[index], to: positions[end - 1] + 1 });
    }
    cursor = index + Math.max(1, needle.length);
  }
  return matches;
}
