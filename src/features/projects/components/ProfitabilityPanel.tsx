import { useMemo } from 'react';
import { usePermissions } from '@/auth';
import { LoadingState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import type { Project } from '@/domain';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { computeProfitability, PROFITABILITY_STATUS_LABELS } from '../api/profitability';

const PARTS = [
  { key: 'material', label: 'Matière', className: 'bg-chart-1' },
  { key: 'labor', label: 'Main-d’œuvre', className: 'bg-chart-2' },
  { key: 'subcontract', label: 'Sous-traitance', className: 'bg-chart-5' },
  { key: 'transport', label: 'Transport', className: 'bg-chart-4' },
  { key: 'sav', label: 'SAV', className: 'bg-chart-3' },
  { key: 'other', label: 'Autres dépenses', className: 'bg-chart-6' },
] as const;

/** Rentabilité d'un projet (à afficher derrière <Can I="costs.view">). */
export function ProfitabilityPanel({ project }: { project: Project }) {
  const { can } = usePermissions();
  const expenses = useList(
    'expenses',
    { where: { project_id: project.id } },
    { enabled: can('finance.view') },
  );
  const tickets = useList('after_sales_tickets', { where: { project_id: project.id } }, { enabled: can('sav.view') });
  const time = useList('time_entries', { where: { project_id: project.id } }, { enabled: can('production.view') });

  const result = useMemo(
    () =>
      computeProfitability(project, {
        expenses: expenses.data ?? [],
        tickets: tickets.data ?? [],
        laborMinutes: (time.data ?? []).reduce((s, t) => s + t.minutes, 0),
      }),
    [project, expenses.data, tickets.data, time.data],
  );
  if (expenses.isLoading || tickets.isLoading) return <LoadingState rows={4} />;

  const scale = Math.max(result.revenue, result.totalCost, 1);
  const tone = result.status === 'rentable' ? 'success' : result.status === 'faible' ? 'warning' : 'danger';

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Prix de vente HT" value={formatMoney(result.revenue)} />
        <Kpi label="Coût de revient" value={formatMoney(result.totalCost)} />
        <Kpi label="Marge" value={formatMoney(result.margin, { signed: true })} tone={result.margin < 0 ? 'text-danger' : 'text-success'} />
        <Kpi
          label="Taux de marge"
          value={formatPercent(result.marginRate)}
          extra={<Badge tone={tone}>{PROFITABILITY_STATUS_LABELS[result.status]}</Badge>}
        />
      </div>

      <div className="flex flex-col gap-2" aria-hidden>
        <Bar label="Vente" width={(result.revenue / scale) * 100}>
          <span className="h-full w-full bg-primary/40" />
        </Bar>
        <Bar label="Coûts" width={(result.totalCost / scale) * 100}>
          {PARTS.map((p) =>
            result[p.key] > 0 ? (
              <span
                key={p.key}
                className={`h-full ${p.className} border-r-2 border-background last:border-r-0`}
                style={{ width: `${(result[p.key] / Math.max(result.totalCost, 1)) * 100}%` }}
              />
            ) : null,
          )}
        </Bar>
      </div>

      <table className="w-full text-sm">
        <caption className="sr-only">Détail du coût de revient</caption>
        <tbody>
          {PARTS.map((p) => (
            <tr key={p.key} className="border-b border-border/50">
              <th scope="row" className="h-10 text-left font-normal">
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${p.className}`} />
                  {p.label}
                  {p.key === 'labor' && result.laborHours > 0 && (
                    <span className="num text-xs text-muted-foreground">({formatNumber(result.laborHours, 1)} h pointées)</span>
                  )}
                </span>
              </th>
              <td className="num text-right">{formatMoney(result[p.key])}</td>
              <td className="num w-20 text-right text-muted-foreground">
                {formatPercent(result.revenue > 0 ? (result[p.key] / result.revenue) * 100 : null, 0)}
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="h-10 text-left font-semibold">Total coûts</th>
            <td className="num text-right font-semibold">{formatMoney(result.totalCost)}</td>
            <td />
          </tr>
        </tbody>
      </table>
      {result.estimatedCost > 0 && (
        <p className="text-sm text-muted-foreground">
          Coût estimé au devis : <span className="num">{formatMoney(result.estimatedCost)}</span> ·{' '}
          {result.overrun > 0 ? (
            <span className="text-danger">dépassement de <span className="num">{formatMoney(result.overrun)}</span></span>
          ) : (
            <span className="text-success">dans le budget</span>
          )}
        </p>
      )}
    </div>
  );
}

function Kpi({ label, value, tone, extra }: { label: string; value: string; tone?: string; extra?: React.ReactNode }) {
  return (
    <div className="rounded-control border border-border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`num mt-1 font-display text-lg font-semibold ${tone ?? ''}`}>{value}</p>
      {extra && <div className="mt-1">{extra}</div>}
    </div>
  );
}

function Bar({ label, width, children }: { label: string; width: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div className="h-4 flex-1">
        <div className="flex h-full overflow-hidden rounded-[4px]" style={{ width: `${Math.max(width, 1)}%` }}>
          {children}
        </div>
      </div>
    </div>
  );
}
