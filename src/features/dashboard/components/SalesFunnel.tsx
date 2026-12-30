import { Funnel } from 'lucide-react';
import { EmptyState } from '@/components/shared';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import type { FunnelStep } from '../api/kpis';
import { Panel, PanelLink } from './Panel';

const STEP_BAR: Record<FunnelStep['id'], string> = {
  leads: 'bg-chart-2',
  quotes: 'bg-chart-5',
  orders: 'bg-chart-3',
  invoiced: 'bg-chart-1',
};

/** Entonnoir commercial : prospect → devis → commande → facturé (12 derniers mois). */
export function SalesFunnel({ steps, loading }: { steps: FunnelStep[]; loading?: boolean }) {
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <Panel
      icon={Funnel}
      eyebrow="Commercial · 12 mois"
      title="Entonnoir commercial"
      action={<PanelLink to="/prospects">Pipeline</PanelLink>}
      loading={loading}
    >
      {!steps.length ? (
        <EmptyState icon={Funnel} title="Aucune donnée commerciale" className="py-8" />
      ) : (
        <ol className="flex flex-col gap-3">
          {steps.map((s, i) => {
            const prev = steps[i - 1];
            const conv = prev && prev.count ? (s.count / prev.count) * 100 : null;
            return (
              <li key={s.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{s.label}</span>
                  <span className="num text-muted-foreground">
                    {formatMoney(s.amount, { compact: true })}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-8 flex-1 overflow-hidden rounded-[10px] bg-muted/70">
                    <div
                      className={`flex h-full items-center rounded-[10px] px-2.5 ${STEP_BAR[s.id]}`}
                      style={{ width: `${Math.max(12, (s.count / max) * 100)}%` }}
                    >
                      <span className="num text-xs font-semibold text-background">
                        {formatNumber(s.count)}
                      </span>
                    </div>
                  </div>
                  <span className="num w-14 shrink-0 text-right text-xs text-muted-foreground">
                    {conv === null ? '' : formatPercent(conv, 0)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {steps.length > 1 && (
        <p className="text-[11px] text-muted-foreground">
          Le pourcentage indique la conversion depuis l’étape précédente.
        </p>
      )}
    </Panel>
  );
}
