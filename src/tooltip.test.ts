import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DropdownMenu } from './DropdownMenu';
import { FontPicker } from './FontPicker';
import { EditorRuler } from './editor-ruler';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = async (node: ReactNode) => {
  await act(async () => {
    root.render(node);
  });
};

/** İpuçları tarayıcının gecikmeli `title` balonu yerine `data-tip` ile CSS'ten gelir. */
describe('editör ipuçları', () => {
  it('açılır menü butonu başlığı data-tip taşır, native title kullanmaz', async () => {
    await render(
      createElement(
        'div',
        null,
        createElement(DropdownMenu, {
          label: 'Madde işareti',
          title: 'Madde işaretli liste',
          icon: createElement('span', null, '•'),
          children: createElement('div', null, 'menü'),
        }),
        createElement(DropdownMenu, {
          label: 'Bul',
          icon: createElement('span', null, '?'),
          children: createElement('div', null, 'menü'),
        }),
      ),
    );

    const [titled, labeled] = [...container.querySelectorAll<HTMLButtonElement>('button')];
    expect(titled.getAttribute('data-tip')).toBe('Madde işaretli liste');
    expect(titled.hasAttribute('title')).toBe(false);
    expect(titled.getAttribute('aria-label')).toBe('Madde işareti');
    expect(labeled.getAttribute('data-tip')).toBe('Bul');
    expect(labeled.hasAttribute('title')).toBe(false);
  });

  it('yazı tipi seçici butonu ipucunu data-tip ile taşır', async () => {
    await render(
      createElement(FontPicker, {
        value: 'Times New Roman',
        mixed: false,
        options: ['Times New Roman', 'Arial'],
        onChange: () => undefined,
      }),
    );

    const button = container.querySelector('.uyap-fontpicker-button')!;
    expect(button.getAttribute('data-tip')).toBe('Yazı tipi');
    expect(button.hasAttribute('title')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Yazı tipi');
  });

  it('cetvel tutamaçları ipuçlarını data-tip ile taşır', async () => {
    await render(
      createElement(EditorRuler, {
        stopsCm: [2],
        onChange: () => undefined,
        indents: { firstLineCm: 0.5, leftCm: 1, rightCm: 2 },
        onIndentsChange: () => undefined,
        margins: { left: 2.5, right: 2 },
      }),
    );

    const stop = container.querySelector('.uyap-ruler-stop')!;
    expect(stop.getAttribute('data-tip')).toBe(
      '2 cm — sürükle taşı, cetvel dışına bırak kaldır',
    );
    expect(stop.hasAttribute('title')).toBe(false);

    const indents = [...container.querySelectorAll('.uyap-ruler-indent')].map((node) =>
      node.getAttribute('data-tip'),
    );
    expect(indents).toEqual([
      'Sol paragraf girintisi',
      'İlk satır girintisi',
      'Sağ paragraf girintisi',
    ]);
  });
});
