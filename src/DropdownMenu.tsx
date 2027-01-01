import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Şerit açılır menüsü.
 *
 * Buton + popover; belge seçimini kaybettirmemek için menü içi
 * `mousedown` engellenir. Escape ve dış tıklama kapatır.
 */
export function DropdownMenu({
  label,
  icon,
  title,
  className = '',
  disabled = false,
  children,
  onOpen,
}: {
  label: string;
  icon: ReactNode;
  title?: string;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={`uyap-menu-root ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        className="uyap-tool uyap-menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        data-tip={title ?? label}
        disabled={disabled}
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            if (next) onOpen?.();
            return next;
          });
        }}
      >
        {icon}
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          className="uyap-menu"
          role="menu"
          aria-label={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('[role="menuitem"]')) {
              setOpen(false);
            }
          }}
          onChange={(event) => {
            if ((event.target as HTMLElement).closest('.uyap-menu-field')) {
              setOpen(false);
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Menü içi komut satırı. */
export function MenuItem({
  children,
  onSelect,
  active = false,
  disabled = false,
}: {
  children: ReactNode;
  onSelect: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={active ? 'uyap-menu-item active' : 'uyap-menu-item'}
      aria-pressed={active}
      disabled={disabled}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}
