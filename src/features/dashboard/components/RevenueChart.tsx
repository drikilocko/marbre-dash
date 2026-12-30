import { ChartColumn } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { Panel, PanelLink } from './Panel';

export interface RevenuePoint {
  month: string;
  revenue: number;
  cashIn: number | null;
}

const axisTick = { fill: 'hsl(var(--muted-foreground))', fontSize: 11 };

/** CA facturé HT sur 12 mois (barres), encaissements (courbe) et ligne d'objectif. */
export function RevenueChart({
  data,
  target,
  targetConfigured,
  loading,
}: {
  data: RevenuePoint[];
  target: number;
  targetConfigured: boolean;
  loading?: boolean;
}) {
  const total = data.reduce((s, p) => s + p.revenue, 0);
  const reached = target ? data.filter((p) => p.revenue >= target).length : 0;
  const withCash = data.some((p) => p.cashIn !== null);
  const rows = data.map((p) => ({ ...p, label: formatDate(`${p.month}-01`, 'monthShort') }));
  const last = rows.length - 1;

  return (
    <Panel
      icon={ChartColumn}
      eyebrow="Ventes · 12 derniers mois"
      title="Chiffre d'affaires facturé"
      action={<PanelLink to="/factures">Factures</PanelLink>}
      loading={loading}
      className="lg:col-span-2"
    >
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-xs text-muted-foreground">Total HT</p>
          <p className="num font-display text-2xl font-semibold">{formatMoney(total)}</p>
        </div>
        {target > 0 && (
          <div>
            <p className="text-xs text-muted-foreground">
              Objectif mensuel{targetConfigured ? '' : ' (moyenne + 10 %)'}
            </p>
            <p className="num text-sm font-medium text-primary-ink">
              {formatMoney(target)} · atteint {formatNumber(reached)} mois sur{' '}
              {formatNumber(data.length)}
            </p>
          </div>
        )}
        <div className="ml-auto flex items-center gap-4 text-xs text-muted-foreground">
          <Legend swatch="bg-foreground/25" label="CA facturé" />
          {withCash && <Legend swatch="bg-chart-3" label="Encaissé" />}
          {target > 0 && <Legend swatch="bg-primary" label="Objectif" dashed />}
        </div>
      </div>
      <div className="h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} />
            <YAxis
              width={52}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => formatMoney(v, { compact: true, withCurrency: false })}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--foreground) / 0.05)' }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (RevenuePoint & { label: string }) | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-control border border-border bg-popover px-3 py-2 text-xs shadow-soft">
                    <p className="mb-1 text-muted-foreground">
                      {formatDate(`${p.month}-01`, 'month')}
                    </p>
                    <p className="num">CA : {formatMoney(p.revenue)}</p>
                    {p.cashIn !== null && (
                      <p className="num text-success">Encaissé : {formatMoney(p.cashIn)}</p>
                    )}
                  </div>
                );
              }}
            />
            <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={34} isAnimationActive={false}>
              {rows.map((r, i) => (
                <Cell
                  key={r.month}
                  fill={
                    i === last
                      ? 'hsl(var(--primary))'
                      : target && r.revenue >= target
                        ? 'hsl(var(--foreground) / 0.38)'
                        : 'hsl(var(--foreground) / 0.18)'
                  }
                />
              ))}
            </Bar>
            {withCash && (
              <Line
                type="monotone"
                dataKey="cashIn"
                stroke="hsl(var(--chart-3))"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            )}
            {target > 0 && (
              <ReferenceLine
                y={target}
                stroke="hsl(var(--primary))"
                strokeDasharray="6 4"
                strokeWidth={1.5}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function Legend({ swatch, label, dashed }: { swatch: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={dashed ? `h-0.5 w-4 ${swatch}` : `h-2.5 w-2.5 rounded-sm ${swatch}`} />
      {label}
    </span>
  );
}
