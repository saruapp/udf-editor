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

describe('arama menüsü', () => {
  it('şeridin sağ kenarında sola doğru açılır, ekrandan taşmaz', () => {
    document.body.innerHTML =
      '<div class="uyap-ribbon-search"><div class="uyap-menu-root"><div class="uyap-menu"></div></div></div>';
    const menu = document.querySelector('.uyap-menu')!;
    expect(declared(menu, 'right')).toContain('0');
    expect(declared(menu, 'left')).toContain('auto');
  });
});

describe('ipuçları (data-tip)', () => {
  it('balon metni data-tip özniteliğinden gelir, varsayılan gizlidir', () => {
    document.body.innerHTML = '<button class="uyap-tool" data-tip="Kalın">B</button>';
    const button = document.querySelector('button')!;
    expect(declared(button, 'content', '::after')).toContain('attr(data-tip)');
    expect(declared(button, 'visibility', '::after')).toContain('hidden');
    expect(declared(button, 'opacity', '::after')).toContain('0');
    expect(declared(button, 'position')).toContain('relative');
  });

  it('hover ve klavye odağında gecikmesiz görünür', () => {
    expect(css).toContain('[data-tip]:hover::before');
    expect(css).toContain('[data-tip]:hover::after');
    expect(css).toContain('[data-tip]:focus-visible::before');
    expect(css).toContain('[data-tip]:focus-visible::after');
    const reveal = css.slice(css.indexOf('[data-tip]:hover::before'));
    expect(reveal).toContain('opacity: 1');
    expect(reveal).toContain('visibility: visible');
    expect(css).not.toContain('transition-delay');
  });

  it('şerit kenarındaki balonlar editör kutusunda kırpılmaz', () => {
    expect(css).toContain('.uyap-editor:has([data-tip]:hover, [data-tip]:focus-visible)');
    expect(css.slice(css.indexOf('.uyap-editor:has('))).toContain('overflow: visible');
  });
});
