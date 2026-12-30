import type { ReactNode } from 'react';
import { BrandMark } from '@/components/layout';
import { UNIT_LABELS, type Client, type Unit } from '@/domain';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import type { CompanyInfo } from '../hooks/useSalesSettings';

export interface DocLine {
  description: string;
  quantity: number;
  unit: Unit;
  unit_price: number;
  total: number;
}

interface BusinessDocumentProps {
  company: CompanyInfo;
  /** « DEVIS », « FACTURE D'ACOMPTE », « AVOIR »… */
  heading: string;
  number: string;
  meta: { label: string; value: ReactNode }[];
  client: Client | null;
  siteAddress?: string | null;
  lines: DocLine[];
  totals: { label: string; value: number; strong?: boolean }[];
  notes?: ReactNode;
  footer?: ReactNode;
}

/** Mise en page A4 d'un devis ou d'une facture : en-tête Artech, FCFA, mentions NIF / RCCM. */
export function BusinessDocument({
  company,
  heading,
  number,
  meta,
  client,
  siteAddress,
  lines,
  totals,
  notes,
  footer,
}: BusinessDocumentProps) {
  return (
    <article className="flex flex-col gap-6 text-[13px] leading-relaxed">
      <header className="flex flex-col gap-4 border-b border-primary/40 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          {company.logo_url ? (
            <img src={company.logo_url} alt={company.name} className="h-14 w-auto" />
          ) : (
            <BrandMark collapsed />
          )}
          <div>
            <p className="font-display text-lg font-semibold">{company.name}</p>
            <p className="text-xs italic text-muted-foreground">{company.slogan}</p>
            <p className="text-xs">{company.address}</p>
            <p className="text-xs">{[company.phone, company.email].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="font-display text-xl font-semibold tracking-wide text-primary-ink">
            {heading}
          </p>
          <p className="num font-semibold">{number}</p>
          <dl className="mt-1 text-xs">
            {meta.map((m) => (
              <div key={m.label} className="flex gap-2 sm:justify-end">
                <dt className="text-muted-foreground">{m.label} :</dt>
                <dd className="num">{m.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-control border border-border p-3">
          <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Client</p>
          {client ? (
            <>
              <p className="font-semibold">{client.name}</p>
              {client.company && <p>{client.company}</p>}
              <p>{[client.address, client.district, client.city].filter(Boolean).join(', ')}</p>
              <p>{client.phone}</p>
              {(client.nif || client.rccm) && (
                <p className="text-xs">
                  {client.nif && <>NIF : {client.nif} </>}
                  {client.rccm && <>· RCCM : {client.rccm}</>}
                </p>
              )}
            </>
          ) : (
            <p>—</p>
          )}
        </div>
        {siteAddress && (
          <div className="rounded-control border border-border p-3">
            <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Chantier</p>
            <p>{siteAddress}</p>
          </div>
        )}
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="py-2 pr-2 font-medium">Désignation</th>
            <th className="px-2 py-2 text-right font-medium">Qté</th>
            <th className="px-2 py-2 font-medium">Unité</th>
            <th className="px-2 py-2 text-right font-medium">P.U. HT</th>
            <th className="py-2 pl-2 text-right font-medium">Total HT</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-border/60 align-top">
              <td className="py-2 pr-2">{l.description}</td>
              <td className="num px-2 py-2 text-right">
                {formatNumber(l.quantity, l.unit === 'u' || l.unit === 'forfait' ? 0 : 2)}
              </td>
              <td className="px-2 py-2">{UNIT_LABELS[l.unit]}</td>
              <td className="num px-2 py-2 text-right">
                {formatMoney(l.unit_price, { withCurrency: false })}
              </td>
              <td className="num py-2 pl-2 text-right">
                {formatMoney(l.total, { withCurrency: false })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="flex flex-col gap-4 sm:flex-row sm:justify-between">
        <div className="max-w-sm text-xs text-muted-foreground">{notes}</div>
        <dl className="min-w-[240px] text-sm">
          {totals.map((t) => (
            <div
              key={t.label}
              className={
                t.strong
                  ? 'mt-1 flex justify-between gap-6 border-t border-primary/40 pt-2 text-base font-semibold'
                  : 'flex justify-between gap-6'
              }
            >
              <dt>{t.label}</dt>
              <dd className="num">{formatMoney(t.value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="mt-4 border-t border-border pt-3 text-center text-[11px] text-muted-foreground">
        {footer}
        <p>
          {company.name} · {company.address} · {company.country} — NIF : {company.nif} · RCCM :{' '}
          {company.rccm}
        </p>
        <p>
          Montants exprimés en francs CFA (FCFA / XOF), sans décimales. Édité le{' '}
          {formatDate(new Date())}.
        </p>
      </footer>
    </article>
  );
}
