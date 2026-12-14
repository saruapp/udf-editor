import type { ReactNode } from 'react';

/**
 * Şerit grubu: kontroller üstte, grup adı altta.
 *
 * UYAP 5.4.20 Giriş şeridi düzenini izler; ince dikey ayraçla ayrılır.
 */
export function RibbonGroup({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`uyap-ribbon-group ${className}`.trim()} role="group" aria-label={label}>
      <div className="uyap-ribbon-group-body">{children}</div>
      <div className="uyap-ribbon-group-label" aria-hidden="true">
        {label}
      </div>
    </div>
  );
}
