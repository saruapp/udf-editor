import { describe, expect, it } from 'vitest';
import {
  CM_TO_PT,
  cmToPt,
  paragraphStylePatch,
  parseInlineStyle,
  parseTabStopsPt,
  ptToCm,
  readParagraphProperties,
  tabStopsCssValue,
  tabStopsToCm,
} from './editor-paragraph';
import { LIST_PATTERNS } from './editor-list-patterns';

describe('paragraf özellikleri', () => {
  it('cm → pt dönüşümü (1 cm ≈ 28.35pt)', () => {
    expect(cmToPt(1)).toBeCloseTo(CM_TO_PT, 2);
    expect(ptToCm(cmToPt(2.5))).toBe(2.5);
  });

  it('stil dizesini ayrıştırır', () => {
    const map = parseInlineStyle('line-height:2; margin-left:25pt');
    expect(map.get('line-height')).toBe('2');
    expect(map.get('margin-left')).toBe('25pt');
  });

  it('mevcut stilden diyalog değerlerini okur', () => {
    const props = readParagraphProperties(
      'line-height:1.5;margin-top:28.35pt;text-indent:-28.35pt;tab-stops:70.87pt',
    );
    expect(props.lineSpacing).toBe('1.5');
    expect(props.spaceBeforeCm).toBeCloseTo(1, 1);
    expect(props.firstLineIndentCm).toBeCloseTo(1, 1);
    expect(props.hanging).toBe(true);
    expect(props.tabStopsCm).toBe('2.5');
  });

  it('değiştirilen değerleri stil yamasına çevirir; boşlar temizlenir', () => {
    const patch = paragraphStylePatch({
      lineSpacing: '2.0',
      spaceBeforeCm: 1,
      spaceAfterCm: 0,
      leftIndentCm: 1.25,
      rightIndentCm: 0,
      firstLineIndentCm: 0.5,
      hanging: false,
      tabStopsCm: '2.5, 7.5',
    });
    expect(patch['line-height']).toBe('2.0');
    expect(patch['margin-top']).toBe('28.35pt');
    expect(patch['margin-bottom']).toBeNull();
    expect(patch['margin-left']).toBe('35.43pt');
    expect(patch['text-indent']).toBe('14.17pt');
    expect(patch['tab-stops']).toBe('70.87pt 212.6pt');
  });

  it('asılı girintide ilk satır negatif yazılır', () => {
    const patch = paragraphStylePatch({
      ...readParagraphProperties(''),
      firstLineIndentCm: 1,
      hanging: true,
    });
    expect(patch['text-indent']).toBe('-28.35pt');
  });
});

describe('çok düzeyli liste desenleri', () => {
  it('5 desen ve 6 düzey taşır', () => {
    expect(LIST_PATTERNS).toHaveLength(5);
    expect(LIST_PATTERNS.every((pattern) => pattern.levels.length === 6)).toBe(true);
  });

  it('ilk desen 1) → a) → i) sırasını izler', () => {
    expect(LIST_PATTERNS[0].levels.slice(0, 3).map((level) => level.type)).toEqual([
      'NUMBER_TYPE_NUMBER_PARANTHESE',
      'NUMBER_TYPE_LATIN_SMALL_PARANTHESE',
      'NUMBER_TYPE_ROMAN_SMALL_DOT',
    ]);
  });

  it('beşinci desen madde işaretleridir', () => {
    expect(LIST_PATTERNS[4].levels.every((level) => level.kind === 'bullet')).toBe(true);
  });
});

describe('sekme durakları — kanonik biçim', () => {
  it('parseTabStopsPt virgül, boşluk, pt ve TabSet üçlüsünü çözer', () => {
    expect(parseTabStopsPt('70.87pt 212.6pt')).toEqual([70.87, 212.6]);
    expect(parseTabStopsPt('36,105')).toEqual([36, 105]);
    expect(parseTabStopsPt('36.0:0:0,105.0:0:0')).toEqual([36, 105]);
    expect(parseTabStopsPt('')).toEqual([]);
  });

  it('tabStopsToCm pt listesini cm’e çevirir', () => {
    expect(tabStopsToCm('70.87pt 212.6pt')).toEqual([2.5, 7.5]);
  });

  it('tabStopsCssValue cm listesini pt CSS’ine çevirir (sıralı)', () => {
    expect(tabStopsCssValue([7.5, 2.5])).toBe('70.87pt 212.6pt');
    expect(tabStopsCssValue([])).toBe('');
  });

  it('readParagraphProperties data-tab-stops değerini okur (yeniden açma)', () => {
    const props = readParagraphProperties('', '70.87pt 212.6pt');
    expect(props.tabStopsCm).toBe('2.5, 7.5');
  });

  it('readParagraphProperties style tab-stops değerini okur', () => {
    const props = readParagraphProperties('tab-stops: 70.87pt 212.6pt');
    expect(props.tabStopsCm).toBe('2.5, 7.5');
  });
});
