import { Node, mergeAttributes } from '@tiptap/core';
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';

/**
 * İsteğe bağlı kutu: uygulamanın belirlediği, yazısı başka yerde düzenlenen blok.
 *
 * Editör kutunun yalnız anahtarını bilir. Adı, açıklaması ve örnek görünümü
 * `contentBoxes` ile gelir, belgeye yazılmaz; çıktıda boş bir
 * `<div data-content-box="anahtar">` kalır ve ne olacağına uygulama karar verir.
 */
export interface ContentBoxView {
  /** Kutunun üstünde yazan ad. */
  readonly name: string;
  readonly description?: string;
  /** Kutuda gri gösterilen örnek; uygulama güvenli HTML vermekle yükümlüdür. */
  readonly sampleHtml?: string;
  /** Açma düğmesinin yazısı; verilmezse düğme yoktur. */
  readonly actionLabel?: string;
  /** Bölüm başlığı: silinemez, taşınamaz, seçilemez. */
  readonly fixed?: boolean;
}

export interface ContentBoxOptions {
  /** Güncel görünümler; her çizimde yeniden okunur. */
  boxes: () => Readonly<Record<string, ContentBoxView>>;
  onOpen: (key: string) => void;
}

interface ContentBoxStorage {
  /** Ekrandaki kutuları yeni görünümle yeniden çizer. */
  refresh: Set<() => void>;
}

declare module '@tiptap/core' {
  interface Storage {
    contentBox: ContentBoxStorage;
  }
}

const element = (tag: string, className: string, text?: string) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const ContentBox = Node.create<ContentBoxOptions, ContentBoxStorage>({
  name: 'contentBox',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return { boxes: () => ({}), onOpen: () => undefined };
  },

  addStorage() {
    return { refresh: new Set() };
  },

  addAttributes() {
    return {
      key: {
        default: '',
        parseHTML: (source) => source.getAttribute('data-content-box'),
        renderHTML: ({ key }) => ({ 'data-content-box': key as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-content-box]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ({ node, view, getPos }) => {
      const key = String(node.attrs.key);
      const dom = element('div', 'udf-content-box');
      dom.dataset.contentBox = key;
      dom.contentEditable = 'false';
      const draw = () => {
        const box = this.options.boxes()[key];
        const fixed = box?.fixed === true;
        dom.classList.toggle('udf-content-box--fixed', fixed);
        const head = element('div', 'udf-content-box-head');
        const texts = element('div', 'udf-content-box-texts');
        texts.append(element('strong', 'udf-content-box-name', box?.name ?? key));
        if (box?.description) {
          texts.append(element('span', 'udf-content-box-description', box.description));
        }
        head.append(texts);
        if (box?.actionLabel) {
          const button = element('button', 'udf-btn udf-btn-primary', box.actionLabel) as HTMLButtonElement;
          button.type = 'button';
          button.setAttribute('aria-label', `${box.name}: ${box.actionLabel}`);
          button.addEventListener('click', () => this.options.onOpen(key));
          head.append(button);
        }
        dom.replaceChildren(head);
        if (box?.sampleHtml) {
          const sample = element('div', 'udf-content-box-sample');
          sample.innerHTML = box.sampleHtml;
          dom.append(sample);
        }
      };
      draw();
      dom.addEventListener('dblclick', (event) => {
        if ((event.target as Element).closest('button')) return;
        if (this.options.boxes()[key]?.actionLabel) this.options.onOpen(key);
      });
      // Kutuya tıklanınca seçilir; Delete siler, Enter açar.
      dom.addEventListener('click', (event) => {
        if ((event.target as Element).closest('button')) return;
        const position = typeof getPos === 'function' ? getPos() : undefined;
        if (position === undefined || this.options.boxes()[key]?.fixed) return;
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, position)));
        view.focus();
      });
      this.storage.refresh.add(draw);
      return {
        dom,
        update: (next) => next.type.name === 'contentBox' && next.attrs.key === key,
        selectNode: () => dom.classList.add('ProseMirror-selectednode'),
        deselectNode: () => dom.classList.remove('ProseMirror-selectednode'),
        stopEvent: (event) => Boolean((event.target as Element | null)?.closest?.('button')),
        ignoreMutation: () => true,
        destroy: () => this.storage.refresh.delete(draw),
      };
    };
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type !== this.type) return false;
        const key = String(selection.node.attrs.key);
        if (this.options.boxes()[key]?.actionLabel) this.options.onOpen(key);
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const { type } = this;
    const isFixed = (key: unknown) => this.options.boxes()[String(key)]?.fixed === true;
    const fixedKeys = (doc: ProseMirrorNode) => {
      const keys: string[] = [];
      doc.descendants((node) => {
        if (node.type === type && isFixed(node.attrs.key)) keys.push(String(node.attrs.key));
        return !node.isTextblock;
      });
      return keys.join('\n');
    };
    const withoutFixed = (fragment: Fragment): Fragment => {
      const nodes: ProseMirrorNode[] = [];
      fragment.forEach((node) => {
        if (node.type === type && isFixed(node.attrs.key)) return;
        nodes.push(node.isLeaf ? node : node.copy(withoutFixed(node.content)));
      });
      return Fragment.from(nodes);
    };
    return [
      new Plugin({
        // Bölüm başlıkları olduğu sırada kalır; sayfalama onları yalnız taşır.
        filterTransaction: (transaction, state) =>
          !transaction.docChanged || fixedKeys(transaction.doc) === fixedKeys(state.doc),
        props: {
          transformPasted: (slice) => {
            const content = withoutFixed(slice.content);
            return content.eq(slice.content)
              ? slice
              : new Slice(content, 0, 0);
          },
          // Seçili kutunun üstüne yazmak onu silmez; yazı altına yeni satır açar.
          handleTextInput: (view, _from, _to, text) => {
            const { selection, schema, tr } = view.state;
            if (!(selection instanceof NodeSelection) || selection.node.type !== type) return false;
            const at = selection.to;
            tr.insert(at, schema.nodes.paragraph.create(null, schema.text(text)));
            tr.setSelection(TextSelection.create(tr.doc, at + 1 + text.length));
            view.dispatch(tr.scrollIntoView());
            return true;
          },
          // Sayfanın sonundaki kutunun altına tıklanınca yazacak satır açılır.
          handleClick: (view, _pos, event) => {
            const page = event.target as HTMLElement;
            const last = page.matches?.('[data-page]')
              ? Array.from(page.children).filter((child) => child.tagName !== 'FOOTER').pop()
              : undefined;
            if (!last?.matches('[data-content-box]')) return false;
            if (event.clientY < last.getBoundingClientRect().bottom) return false;
            const at = view.posAtDOM(last, 0) + 1;
            const { tr, schema } = view.state;
            if (tr.doc.resolve(at).nodeBefore?.type !== type) return false;
            tr.insert(at, schema.nodes.paragraph.create());
            tr.setSelection(TextSelection.create(tr.doc, at + 1));
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});
