import {
  useEffect,
  useId,
  useRef,
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { X } from 'lucide-react';

/** Paket içi minimal UI primitifleri (portal/uygulama bağımsız). */

export function Button({
  children,
  onClick,
  disabled,
  className = '',
  type = 'button',
  variant,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
  variant?: 'secondary' | 'danger' | 'ghost' | 'primary';
}) {
  return (
    <button
      type={type}
      className={`udf-btn${variant ? ` udf-btn-${variant}` : ''} ${className}`.trim()}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Input({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  placeholder,
  min,
  max,
  step,
  list,
  id,
  hint,
}: {
  label: string;
  value: string | number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  inputMode?: 'decimal' | 'numeric';
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  list?: string;
  id?: string;
  hint?: string;
}) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="udf-field">
      <label className="udf-field-label" htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        className="udf-input"
        type={type}
        value={String(value)}
        onChange={onChange}
        inputMode={inputMode}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        list={list}
      />
      {hint && <span className="udf-field-hint">{hint}</span>}
    </div>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
  id,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  disabled?: boolean;
  hint?: string;
  id?: string;
}) {
  const generated = useId();
  const selectId = id ?? generated;
  return (
    <div className="udf-field">
      <label className="udf-field-label" htmlFor={selectId}>{label}</label>
      <select
        id={selectId}
        className="udf-select"
        value={value}
        onChange={onChange}
        disabled={disabled}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <span className="udf-field-hint">{hint}</span>}
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  className = '',
}: {
  label: string;
  checked: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  className?: string;
}) {
  return (
    <label className={`udf-checkbox ${className}`.trim()}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

export function Card({
  children,
  className = '',
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`udf-card ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="udf-page-header">
      <div>
        <h1 className="udf-page-title">{title}</h1>
        {subtitle && <p className="udf-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="udf-page-actions">{actions}</div>}
    </header>
  );
}

/** Native `<dialog>` tabanlı modal (odak tuzağı + Esc). */
export function WorkspaceDialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    node?.showModal();
    return () => {
      if (node?.open) node.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={wide ? 'udf-dialog udf-dialog-wide' : 'udf-dialog'}
      aria-label={title}
      onCancel={onClose}
    >
      <div className="udf-dialog-heading">
        <h2>{title}</h2>
        <button
          type="button"
          className="udf-icon-button"
          aria-label="Kapat"
          data-tip="Kapat"
          onClick={onClose}
        >
          <X aria-hidden="true" size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Onayla',
  tone = 'danger',
  busy = false,
  busyLabel = 'İşleniyor…',
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  busyLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <WorkspaceDialog title={title} onClose={onClose}>
      <div className="udf-confirm-body">{message}</div>
      <div className="udf-actions">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Vazgeç
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          className={tone === 'primary' ? 'save' : undefined}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? busyLabel : confirmLabel}
        </Button>
      </div>
    </WorkspaceDialog>
  );
}
