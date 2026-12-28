import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { bodyBlocks, canContinue, firstText, isFiller } from './editor-flow';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { HEADING_SIZES_PT, uyapLineHeightPt } from 'js-udf-tools/browser';

/** `styles.css`teki şablon sınıflarının ve başlıkların puntosu. */
const CLASS_SIZES: Record<string, number> = {
  title: 13,
  small: 10,
  'small-bold': 10,
  'kvkk-title': 10,
  kvkk: 9,
};

const DEFAULT_SIZE = 12;
const DEFAULT_FAMILY = 'Times New Roman';

interface Font {
  family: string | null;
  size: number;
}

function sizeOf(value: unknown): number | null {
  const match = /^\s*([\d.]+)\s*(pt|px)?/.exec(String(value ?? ''));
  if (!match) return null;
  const size = Number.parseFloat(match[1]) * (match[2] === 'px' ? 0.75 : 1);
  return size > 0 ? size : null;
}

function inlineStyle(node: Node, property: string): string | null {
  const match = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i').exec(
    String(node.attrs.style ?? ''),
  );
  return match ? match[1].trim() : null;
}

/** İşaretsiz yazının yazı tipi: paragrafın kendi stili, sınıfı ya da başlık düzeyi. */
function blockFont(block: Node): Font {
  const byClass = String(block.attrs.class ?? '')
    .split(/\s+/)
    .map((name) => CLASS_SIZES[name])
    .find(Boolean);
  return {
    family: inlineStyle(block, 'font-family'),
    size:
      sizeOf(inlineStyle(block, 'font-size')) ??
      byClass ??
      (block.type.name === 'heading'
        ? HEADING_SIZES_PT[block.attrs.level as number]
        : undefined) ??
      DEFAULT_SIZE,
  };
}

function textFont(node: Node, base: Font): Font {
  const attrs = node.marks.find(
    (mark) => mark.type.name === 'textStyle',
  )?.attrs;
  return {
    family: (attrs?.fontFamily as string | null) || base.family,
    size: sizeOf(attrs?.fontSize) ?? base.size,
  };
}

/** Satır aralığı çarpanı; `20pt` gibi mutlak değerde `null` (dokunulmaz). */
function spacingOf(block: Node): number | null {
  const value = String(
    block.attrs.lineHeight ?? inlineStyle(block, 'line-height') ?? '1',
  ).trim();
  if (value === 'normal') return 1;
  return /^\d*\.?\d+$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

/** Paragrafın süslemeleri; konumlar paragrafın başına göredir. */
interface BlockLines {
  style: string;
  inline: { from: number; to: number; style: string; leaf: boolean }[];
}

/**
 * Paragrafın satır yükseklikleri (docs/UDF_EDITOR.md §21, madde 9).
 *
 * Bütün yazısı aynı boydaysa yükseklik paragrafa verilir. Karışıksa paragraf 0
 * olur ve her yazı kendi yüksekliğini taşır; satırı içindeki en yüksek yazı açar.
 */
export function blockLines(block: Node): BlockLines | null {
  const spacing = spacingOf(block);
  if (spacing === null) return null;
  const base = blockFont(block);
  const heightOf = (font: Font) =>
    uyapLineHeightPt(font.family ?? DEFAULT_FAMILY, font.size, spacing);
  const styleOf = (font: Font) =>
    `line-height:${heightOf(font)}pt;font-size:${font.size}pt;` +
    `font-family:${font.family ?? 'inherit'}`;

  const texts: { from: number; to: number; font: Font }[] = [];
  const breaks: number[] = [];
  let images = 0;
  block.forEach((child, offset) => {
    if (child.isText) {
      texts.push({
        from: offset,
        to: offset + child.nodeSize,
        font: textFont(child, base),
      });
    } else if (child.type.name === 'hardBreak') breaks.push(offset);
    else if (child.type.name === 'image') images += 1;
  });

  if (texts.length === 0) {
    // Yalnız resim taşıyan satır resmin boyu kadardır.
    const imageOnly = images > 0 && breaks.length === 0;
    return { style: imageOnly ? 'line-height:0' : styleOf(base), inline: [] };
  }
  const first = texts[0].font;
  if (
    texts.every(
      ({ font }) => font.family === first.family && font.size === first.size,
    )
  ) {
    return { style: styleOf(first), inline: [] };
  }
  return {
    style: 'line-height:0',
    inline: [
      ...texts.map(({ from, to, font }) => ({
        from,
        to,
        style: `line-height:${heightOf(font)}pt`,
        leaf: false,
      })),
      // Yalnız satır sonu taşıyan boş satır da yer kaplar.
      ...breaks.map((from) => ({
        from,
        to: from + 1,
        style: `line-height:${heightOf(base)}pt`,
        leaf: true,
      })),
    ],
  };
}

/**
 * Paragraf boşluğunu iç boşluğa çevirir. Hücrede ve listede art arda gelen iki
 * paragrafın kenar boşlukları tarayıcıda birleşir, UYAP'ta toplanır; sayfanın
 * kendi paragrafları esnek kutuda durduğu için zaten toplanır.
 */
function spacingStyle(block: Node): string {
  const { style = '' } = block.attrs;
  return ['top', 'bottom']
    .map((side) => [side, inlineMargin(String(style ?? ''), side)] as const)
    .filter(([, value]) => value !== null)
    .map(([side, value]) => `;margin-${side}:0;padding-${side}:${value}`)
    .join('');
}

/** `margin-top: 1pt` ya da `margin: 1pt 0 2pt` içindeki üst/alt değer. */
export function inlineMargin(style: string, side: string): string | null {
  let value: string | null = null;
  for (const [, name, declared] of style.matchAll(
    /(?:^|;)\s*(margin(?:-top|-bottom)?)\s*:\s*([^;]+)/gi,
  )) {
    const parts = declared.trim().split(/\s+/);
    if (name.toLowerCase() === `margin-${side}`) value = parts[0];
    else if (name.toLowerCase() === 'margin') {
      value = side === 'top' ? parts[0] : (parts[2] ?? parts[0]);
    }
  }
  return value && !/^(?:0\D*$|-|auto)/.test(value) ? value : null;
}

const cache = new WeakMap<Node, BlockLines | null>();

function linesOf(block: Node): BlockLines | null {
  let lines = cache.get(block);
  if (lines === undefined) {
    lines = blockLines(block);
    cache.set(block, lines);
  }
  return lines;
}

/**
 * Sayfa sonunda bölünen paragrafların ilk parçaları. Parçanın son satırı
 * paragrafın sonu değildir: o da iki yana yaslanır, paragraf sonu payı almaz.
 */
function splitTexts(doc: Node): Set<Node> {
  const texts = new Set<Node>();
  const visit = (upper: Node | undefined, lower: Node | undefined): void => {
    if (!canContinue(upper, lower)) return;
    if (lower!.isTextblock) texts.add(upper!);
    else if (upper!.type.name === 'tableRow') {
      upper!.forEach((cell, _offset, index) => {
        visit(lastOf(cell), lower!.maybeChild(index)?.firstChild ?? undefined);
      });
    } else {
      const children = lower!.children.filter((child) => !isFiller(child));
      visit(lastOf(upper!), children[0]);
    }
  };
  for (let index = 1; index < doc.childCount; index += 1) {
    const upper = bodyBlocks(doc.child(index - 1), 0);
    visit(upper[upper.length - 1]?.node, bodyBlocks(doc.child(index), 0)[0]?.node);
  }
  return texts;
}

const lastOf = (node: Node) => node.lastChild ?? undefined;

/** Üst boşluğu önceki sayfada kalan paragraflar (`Page.spaceLeft`). */
function textsWithoutSpace(doc: Node): Set<Node> {
  const texts = new Set<Node>();
  doc.forEach((page) => {
    const text = page.attrs.spaceLeft ? firstText(bodyBlocks(page, 0)[0]?.node) : null;
    if (text) texts.add(text);
  });
  return texts;
}

const NO_SPACE_ABOVE = ';margin-top:0;padding-top:0';

function decorate(doc: Node): DecorationSet {
  const decorations: Decoration[] = [];
  const split = splitTexts(doc);
  const spaceless = textsWithoutSpace(doc);
  doc.descendants((node, position, parent) => {
    if (!node.isTextblock) return true;
    const lines = linesOf(node) ?? { style: '', inline: [] };
    const style =
      lines.style +
      (parent?.type.name === 'page' ? '' : spacingStyle(node)) +
      // Sayfaya bölünen paragrafın devamı ilk satır değildir.
      (node.attrs.continuation ? `${NO_SPACE_ABOVE};text-indent:0` : '') +
      (spaceless.has(node) ? NO_SPACE_ABOVE : '') +
      (split.has(node) && node.attrs.textAlign === 'justify'
        ? ';text-align-last:justify'
        : '');
    const mark = split.has(node) ? { 'data-split': 'true' } : {};
    if (!style && !split.has(node)) return false;
    decorations.push(
      Decoration.node(position, position + node.nodeSize, { style, ...mark }),
      ...lines.inline.map(({ from, to, style, leaf }) =>
        Decoration.inline(
          position + 1 + from,
          position + 1 + to,
          leaf ? { nodeName: 'span', style } : { style },
        ),
      ),
    );
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

const lineHeightKey = new PluginKey<DecorationSet>('uyapLineHeight');

/**
 * Satırları UYAP Doküman Editörü'nün yüksekliğinde gösterir.
 *
 * Yalnız ekrandaki süslemedir; belgeye ve dosyaya yazılan satır aralığı değişmez.
 */
export const UyapLineHeight = Extension.create({
  name: 'uyapLineHeight',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: lineHeightKey,
        state: {
          init: (_config, state) => decorate(state.doc),
          apply: (tr, value) => (tr.docChanged ? decorate(tr.doc) : value),
        },
        props: {
          decorations: (state) => lineHeightKey.getState(state),
        },
      }),
    ];
  },
});
