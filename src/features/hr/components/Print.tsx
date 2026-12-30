import { Printer } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { useList } from '@/data/hooks';

const STYLE_ID = 'hr-print-style';
/**
 * À l'impression, seul le contenu du portail est imprimé (le reste de l'application est masqué).
 * Le portail porte la classe `light` : les jetons du thème clair (travertin) s'appliquent.
 */
const PRINT_CSS = `
.hr-print-root { display: none; }
@media print {
  body > *:not(.hr-print-root) { display: none !important; }
  .hr-print-root { display: block !important; }
  .hr-print-page { break-after: page; page-break-after: always; }
  .hr-print-page:last-child { break-after: auto; page-break-after: auto; }
  @page { size: A4; margin: 12mm; }
}`;

/** Rendu réservé à l'impression (window.print). */
export function PrintPortal({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = PRINT_CSS;
      document.head.appendChild(style);
    }
    const el = document.createElement('div');
    el.className = 'hr-print-root light bg-background text-foreground';
    document.body.appendChild(el);
    setHost(el);
    return () => {
      el.remove();
    };
  }, []);
  return host ? createPortal(children, host) : null;
}

export function PrintButton({ label = 'Imprimer' }: { label?: string }) {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer /> {label}
    </Button>
  );
}

export interface CompanyInfo {
  name: string;
  slogan?: string;
  address?: string;
  phone?: string;
  email?: string;
  nif?: string;
  rccm?: string;
}

/** Coordonnées de la société (paramètre `company`) pour les en-têtes. */
export function useCompany(): CompanyInfo {
  const q = useList('settings', { where: { key: 'company' } }, { retry: false });
  const v = q.data?.[0]?.value as Partial<CompanyInfo> | undefined;
  return { name: 'Artech Marbrerie', ...v } as CompanyInfo;
}

/** En-tête de document imprimé (logo texte + coordonnées). */
export function DocumentHeader({
  company,
  title,
  subtitle,
}: {
  company: CompanyInfo;
  title: string;
  subtitle?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-border pb-4">
      <div>
        <p className="font-display text-xl font-bold tracking-wide text-primary-ink">
          {company.name}
        </p>
        {company.slogan && <p className="text-xs text-muted-foreground">{company.slogan}</p>}
        <p className="mt-2 text-xs text-muted-foreground">
          {[company.address, company.phone, company.email].filter(Boolean).join(' · ')}
        </p>
        {(company.nif || company.rccm) && (
          <p className="text-xs text-muted-foreground">
            {company.nif && `NIF ${company.nif}`} {company.rccm && `· RCCM ${company.rccm}`}
          </p>
        )}
      </div>
      <div className="text-right">
        <p className="font-display text-lg font-semibold">{title}</p>
        {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
      </div>
    </div>
  );
}
