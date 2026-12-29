import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Satır bölme ve sekme kuralları (SPEC §9.77 AK4).
 *
 * Portal belgeyi `.udf-editor-root` sarmalayıcısı olmadan çizer; kural
 * sarmalayıcıya bağlı kalırsa satır "Kadıköy/" ile bölünür.
 */
const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

/** Seçicisi öğeye uyan kuralların o özellikteki değerleri. */
const declared = (element: Element, property: string, pseudo = ''): string[] => {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  return Array.from(style.sheet!.cssRules)
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter((rule) =>
      rule.selectorText.split(',').some((part) => {
        const selector = part.trim();
        if (pseudo ? !selector.endsWith(pseudo) : selector.includes('::')) return false;
        try {
          return element.matches(selector.slice(0, selector.length - pseudo.length));
        } catch {
          return false;
        }
      }),
    )
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean);
};

const draw = (wrapper: string, name: string): Element => {
  document.body.innerHTML = `<div class="${wrapper}"><div class="uyap-editor-content"><p><span class="${name}">Kadıköy/İstanbul</span></p></div></div>`;
  return document.querySelector(`.${name}`)!;
};

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe.each([
  ['editör sarmalayıcısıyla', 'udf-editor-root'],
  ['sarmalayıcısız (portal)', 'portal'],
])('%s', (_label, wrapper) => {
  it('kelime ve sekme satır içinde bölünmez', () => {
    expect(declared(draw(wrapper, 'uyap-word'), 'white-space')).toContain('pre');
    expect(declared(draw(wrapper, 'udf-tab'), 'white-space')).toContain('pre');
  });

  it('parçalı kelime bitişik kalır, yeni satıra geçen kelime başa alınır', () => {
    expect(declared(draw(wrapper, 'uyap-word-join'), 'content', '::after')).toHaveLength(1);
    expect(declared(draw(wrapper, 'uyap-word-start'), 'white-space', '::before')).toContain('pre');
  });
});
