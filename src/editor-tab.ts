import { Node, mergeAttributes } from '@tiptap/core';

/**
 * UDF sekmesi (satır içi atom).
 *
 * Editörde `\t` metni yerine bu düğüm kullanılır; böylece genişliği hedef
 * tab durağına göre **ölçülerek** ayarlanabilir. Dışa aktarımda yine `\t`
 * metni olarak serileşir; `js-udf-tools` bunu `<tab/>` elemanına çevirir.
 *
 * Durak genişliği `expandUdfTabStops` ile (paragrafın `data-tab-stops`
 * değerine göre) uygulanır; `TabSet` yoksa `\t` olağan davranır.
 */
export const UdfTab = Node.create({
  name: 'udfTab',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: false,
  parseHTML() {
    return [{ tag: 'span.udf-tab' }, { tag: 'udf-tab' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: 'udf-tab' }),
      '\t',
    ];
  },
});
