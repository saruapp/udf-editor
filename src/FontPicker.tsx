import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { foldTurkish } from './editor-textcase';

/** Sembol fontları: adı kendi fontuyla yazmak okunaksız olur. */
const SYMBOL_FONTS = new Set([
  'Wingdings',
  'Wingdings 2',
  'Wingdings 3',
  'Webdings',
  'Symbol',
  'Marlett',
  'Bookshelf Symbol 7',
  'MS Outlook',
  'MT Extra',
  'Segoe MDL2 Assets',
  'Segoe Fluent Icons',
  'Segoe UI Symbol',
  'Segoe UI Emoji',
  'MS Reference Specialty',
]);

const READABLE_FALLBACK =
  'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function fontStyle(font: string): React.CSSProperties {
  if (SYMBOL_FONTS.has(font)) return { fontFamily: READABLE_FALLBACK };
  return { fontFamily: `'${font.replace(/'/g, "\\'")}', ${READABLE_FALLBACK}` };
}

/**
 * Yazı tipi seçici.
 *
 * Her seçenek kendi fontuyla yazılır; uzun listede ada göre arama (Türkçe
 * harf katlaması) çalışır. Menü açılırken belge seçimi korunur
 * (`mousedown` engellenir). Sembol fontlarında ad okunabilir kalır.
 */
export function FontPicker({
  value,
  mixed,
  options,
  onChange,
}: {
  value: string;
  mixed: boolean;
  options: string[];
  onChange: (font: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const filtered = useMemo(() => {
    const needle = foldTurkish(query.trim());
    if (!needle) return options;
    return options.filter((font) => foldTurkish(font).includes(needle));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (!open) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((current) => Math.min(filtered.length - 1, current + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((current) => Math.max(0, current - 1));
      }
      if (event.key === 'Enter' && filtered[activeIndex]) {
        event.preventDefault();
        onChange(filtered[activeIndex]);
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, filtered, activeIndex, onChange]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`,
    );
    node?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const display = mixed ? 'Karışık' : value || 'Times New Roman';

  return (
    <div className="uyap-fontpicker" ref={rootRef}>
      <button
        type="button"
        className="uyap-fontpicker-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="Yazı tipi"
        data-tip="Yazı tipi"
        style={mixed ? undefined : fontStyle(display)}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          setOpen((current) => !current);
          setQuery('');
          setActiveIndex(Math.max(0, options.indexOf(value)));
        }}
      >
        <span className="uyap-fontpicker-value" style={fontStyle(display)}>
          {display}
        </span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="uyap-fontpicker-popover" onMouseDown={(event) => event.preventDefault()}>
          <input
            className="uyap-fontpicker-search"
            aria-label="Yazı tipi ara"
            placeholder="Font ara…"
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
          />
          <div
            id={menuId}
            ref={listRef}
            className="uyap-fontpicker-list"
            role="listbox"
            aria-label="Yazı tipleri"
          >
            {filtered.length === 0 && (
              <p className="muted small">Eşleşen font yok.</p>
            )}
            {filtered.map((font, index) => {
              const selected = !mixed && font === value;
              return (
                <button
                  key={font}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-index={index}
                  className={
                    index === activeIndex
                      ? 'uyap-fontpicker-option active'
                      : 'uyap-fontpicker-option'
                  }
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    onChange(font);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <span style={fontStyle(font)}>{font}</span>
                  {SYMBOL_FONTS.has(font) && (
                    <span className="uyap-fontpicker-sample" style={{ fontFamily: `'${font}'` }}>
                      Aa
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
