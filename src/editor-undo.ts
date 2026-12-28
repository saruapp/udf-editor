import { Extension } from '@tiptap/core';
import { isHistoryTransaction } from '@tiptap/pm/history';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';

export interface UndoWithPagesOptions {
  /** Sayfalaması henüz yapılmamış kullanıcı işlemi. */
  waiting: () => Transaction | null;
}

/** Sayfalama beklerken gelen işlem öncekiyle birlikte mi geri alınmalı? */
export function joinsWaiting(tr: Transaction, waiting: Transaction | null): boolean {
  return (
    waiting !== null &&
    !isHistoryTransaction(waiting) &&
    tr.docChanged &&
    !isHistoryTransaction(tr) &&
    tr.getMeta('addToHistory') !== false &&
    !tr.getMeta('appendedTransaction')
  );
}

/**
 * Ctrl+Z her zaman sayfalanmış bir belgeye döner (docs/UDF_EDITOR.md §23).
 *
 * Sayfalama bir sonraki karede yapılır. Arada gelen ikinci işlem ayrı bir geri
 * alma adımı olsaydı, geri alınınca belge sayfalanmamış hâline döner, yeniden
 * sayfalanır ve daha eski adımların konumları kayardı. Bu yüzden aynı adıma
 * eklenir; bölünmüş tabloyu birleştirip sütun eklemek de böylece tek adımdır.
 */
export const UndoWithPages = Extension.create<UndoWithPagesOptions>({
  name: 'undoWithPages',
  addOptions: () => ({ waiting: () => null }),
  addProseMirrorPlugins() {
    const { waiting } = this.options;
    return [
      new Plugin({
        key: new PluginKey('undoWithPages'),
        filterTransaction: (tr) => {
          const previous = waiting();
          if (joinsWaiting(tr, previous)) tr.setMeta('appendedTransaction', previous);
          return true;
        },
      }),
    ];
  },
});
