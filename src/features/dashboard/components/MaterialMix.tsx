import { ChartPie } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { EmptyState } from '@/components/shared';
import { formatMoney, formatPercent } from '@/lib/format';
import type { MixSlice } from '../api/kpis';
import { Panel, PanelLink } from './Panel';
import { chartColor } from './tones';

const SWATCH = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5', 'bg-chart-6'];

/** Répartition des ventes de matière (devis acceptés, 12 mois) par famille. */
export function MaterialMix({ slices, loading }: { slices: MixSlice[]; loading?: boolean }) {
  // Au-delà de 5 familles, on regroupe le reste pour garder un anneau lisible.
  const top = slices.slice(0, 5);
  const rest = slices.slice(5);
  const data = rest.length
    ? [
        ...top,
        {
          key: 'reste',
          label: 'Autres familles',
          amount: rest.reduce((s, x) => s + x.amount, 0),
          share: rest.reduce((s, x) => s + x.share, 0),
        },
      ]
    : top;
  const total = data.reduce((s, x) => s + x.amount, 0);

  return (
    <Panel
      icon={ChartPie}
      eyebrow="Ventes par matière · 12 mois"
      title="Répartition des ventes"
      action={<PanelLink to="/stock/matieres">Matières</PanelLink>}
      loading={loading}
    >
      {!total ? (
        <EmptyState
          icon={ChartPie}
          title="Aucune vente de matière"
          description="Les devis acceptés alimenteront ce graphique."
          className="py-8"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="relative mx-auto h-[170px] w-[170px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="amount"
                  nameKey="label"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {data.map((s, i) => (
                    <Cell key={s.key} fill={chartColor(i)} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    const s = payload?.[0]?.payload as MixSlice | undefined;
                    if (!active || !s) return null;
                    return (
                      <div className="rounded-control border border-border bg-popover px-2.5 py-1.5 text-xs shadow-soft">
                        <p className="font-medium">{s.label}</p>
                        <p className="num text-muted-foreground">{formatMoney(s.amount)}</p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] text-muted-foreground">Total HT</span>
              <span className="num font-display text-base font-semibold">
                {formatMoney(total, { compact: true })}
              </span>
            </div>
          </div>
          <ul className="flex flex-col gap-2.5">
            {data.map((s, i) => (
              <li key={s.key} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SWATCH[i % 6]}`} />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="num shrink-0 text-muted-foreground">
                    {formatPercent(s.share, 1)}
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${SWATCH[i % 6]}`}
                    style={{ width: `${Math.max(2, s.share)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
