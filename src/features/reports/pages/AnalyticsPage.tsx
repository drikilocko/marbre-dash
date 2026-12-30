import { createColumnHelper } from '@tanstack/react-table';
import { ChartPie, Clock, Gauge, Percent, Recycle, UserX, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useList } from '@/data/hooks';
import { formatDate, formatM2, formatMoney, formatNumber, formatPercent, todayIso } from '@/lib/format';
import { PERIOD_LABELS, periodRange } from '@/lib/period';
import { useUiStore } from '@/stores/ui';
import {
  absenteeism,
  invoicedRevenue,
  materialYield,
  payrollToRevenue,
  productivity,
  quoteConversion,
  quoteToInstallDelay,
  topClients,
  topMaterials,
  type ProductivityRow,
  type RankRow,
} from '../api/analytics';
import { useReportContext } from '../hooks/useReportData';

const axisTick = { fill: 'hsl(var(--muted-foreground))', fontSize: 11 };
const tooltipStyle = { background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 10 };
const pcol = createColumnHelper<ProductivityRow>();

export default function AnalyticsPage() {
  const { can } = usePermissions();
  const period = useUiStore((s) => s.period);
  const { current } = useMemo(() => periodRange(period), [period]);
  const today = todayIso();
  const ctx = useReportContext(today);
  const opt = (perm: string) => ({ enabled: can(perm) });
  const slabs = useList('slabs', undefined, opt('stock.view'));
  const offcuts = useList('offcuts', undefined, opt('stock.view'));
  const quotes = useList('quotes', undefined, opt('quotes.view'));
  const lines = useList('quote_lines', undefined, opt('quotes.view'));
  const projects = useList('projects', undefined, opt('projects.view'));
  const installations = useList('installations', undefined, opt('projects.view'));
  const invoices = useList('invoices', undefined, opt('invoices.view'));
  const attendances = useList('attendances', undefined, opt('hr.attendance.view'));
  const payroll = useList('payroll_runs', undefined, opt('hr.payroll.view'));
  const operations = useList('operations', undefined, opt('production.view'));
  const machines = useList('machines', undefined, opt('machines.view'));
  const [prodBy, setProdBy] = useState<'operator' | 'machine'>('operator');

  const yieldStats = useMemo(() => materialYield(slabs.data ?? [], offcuts.data ?? []), [slabs.data, offcuts.data]);
  const conversion = useMemo(() => quoteConversion(quotes.data ?? [], current), [quotes.data, current]);
  const delay = useMemo(
    () => quoteToInstallDelay(projects.data ?? [], quotes.data ?? [], installations.data ?? [], current),
    [projects.data, quotes.data, installations.data, current],
  );
  const revenue = useMemo(() => invoicedRevenue(invoices.data ?? [], current), [invoices.data, current]);
  const payrollRatio = useMemo(() => payrollToRevenue(payroll.data ?? [], revenue, current), [payroll.data, revenue, current]);
  const absence = useMemo(() => absenteeism(attendances.data ?? [], current), [attendances.data, current]);
  const absenceTrend = useMemo(() => absenteeism(attendances.data ?? [], null).monthly.slice(-12), [attendances.data]);
  const clientsTop = useMemo(() => topClients(invoices.data ?? [], current, ctx.clientName, 8), [invoices.data, current, ctx]);
  const materialsTop = useMemo(() => topMaterials(quotes.data ?? [], lines.data ?? [], current, ctx.materialName, 8), [quotes.data, lines.data, current, ctx]);
  const machineName = useMemo(() => new Map((machines.data ?? []).map((m) => [m.id, m.name])), [machines.data]);
  const prodRows = useMemo(
    () => productivity(operations.data ?? [], prodBy, current, prodBy === 'operator' ? ctx.employeeName : (id) => machineName.get(id) ?? 'Machine'),
    [operations.data, prodBy, current, ctx, machineName],
  );

  const pending = (q: { isLoading: boolean }) => q.isLoading;
  const prodColumns = useMemo(
    () => [
      pcol.accessor('label', { header: prodBy === 'operator' ? 'Opérateur' : 'Machine', meta: { mobile: 'primary' } }),
      pcol.accessor('operations', { header: 'Opérations', cell: (c) => formatNumber(c.getValue()), meta: { align: 'right', mobile: 'secondary' } }),
      pcol.accessor('plannedMinutes', { header: 'Temps prévu', cell: (c) => `${formatNumber(c.getValue() / 60, 1)} h`, meta: { align: 'right', mobile: 'hidden' } }),
      pcol.accessor('actualMinutes', { header: 'Temps réel', cell: (c) => `${formatNumber(c.getValue() / 60, 1)} h`, meta: { align: 'right', mobile: 'hidden' } }),
      pcol.accessor((r) => r.efficiency ?? 0, {
        id: 'efficiency',
        header: 'Efficacité',
        cell: (c) => <span className={(c.row.original.efficiency ?? 0) >= 100 ? 'text-success' : 'text-warning'}>{formatPercent(c.row.original.efficiency, 0)}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [prodBy],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Analyses" description={`Indicateurs clés · ${PERIOD_LABELS[period].toLowerCase()} (sélecteur de période en haut)`} icon={ChartPie} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {can('stock.view') && (
          <>
            <StatCard label="Rendement matière" value={formatPercent(yieldStats.yieldRate)} icon={Gauge} loading={pending(slabs) || pending(offcuts)} hint={`sur ${formatM2(yieldStats.consumedM2, 0)}`} />
            <StatCard label="Taux de chute" value={formatPercent(yieldStats.wasteRate)} icon={Recycle} loading={pending(slabs) || pending(offcuts)} hint={`${formatPercent(yieldStats.offcutReuseRate, 0)} réemployées`} />
          </>
        )}
        {can('quotes.view') && (
          <StatCard label="Transformation des devis" value={formatPercent(conversion.rate)} icon={Percent} loading={pending(quotes)} hint={`${formatNumber(conversion.accepted)} / ${formatNumber(conversion.sent)}`} />
        )}
        {can(['projects.view', 'quotes.view']) && (
          <StatCard label="Délai devis → pose" value={delay.median === null ? '—' : `${formatNumber(delay.median)} j`} icon={Clock} loading={pending(projects) || pending(installations)} hint={delay.count ? `médiane · moyenne ${formatNumber(delay.average ?? 0)} j` : 'aucune pose terminée'} />
        )}
        {can('hr.attendance.view') && (
          <StatCard label="Absentéisme" value={formatPercent(absence.rate)} icon={UserX} higherIsBetter={false} loading={pending(attendances)} hint={`${formatNumber(absence.absent)} j d’absence`} />
        )}
        {can(['hr.payroll.view', 'invoices.view']) && (
          <StatCard label="Masse salariale / CA" value={formatPercent(payrollRatio.rate)} icon={Wallet} loading={pending(payroll) || pending(invoices)} hint={formatMoney(payrollRatio.payroll, { compact: true })} />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {can('invoices.view') && <RankChart title="Top clients" description="CA facturé HT sur la période" rows={clientsTop} valueLabel="CA HT" color="hsl(var(--chart-1))" />}
        {can('quotes.view') && (
          <RankChart
            title="Top matières"
            description="Montant HT des devis acceptés (m² dans l’infobulle)"
            rows={materialsTop}
            valueLabel="Vendu HT"
            color="hsl(var(--chart-2))"
            extra={(r) => formatM2(r.quantity)}
          />
        )}
      </div>

      {can('hr.attendance.view') && (
        <Card>
          <CardHeader>
            <CardTitle>Absentéisme mensuel</CardTitle>
            <CardDescription>Jours d’absence / jours théoriques, 12 derniers mois disponibles.</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {absenceTrend.length < 2 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Pas assez de présences enregistrées.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={absenceTrend} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={(m: string) => formatDate(`${m}-01`, 'monthShort')} tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => formatPercent(v, 0)} tick={axisTick} axisLine={false} tickLine={false} width={48} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(m: string) => formatDate(`${m}-01`, 'month')} formatter={(v: number) => [formatPercent(v), 'Absentéisme']} />
                  <Line type="monotone" dataKey="rate" stroke="hsl(var(--chart-4))" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      )}

      {can('production.view') && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">Productivité atelier</h2>
            <div className="flex gap-1" role="group" aria-label="Regrouper par">
              <Button size="sm" variant={prodBy === 'operator' ? 'secondary' : 'ghost'} aria-pressed={prodBy === 'operator'} onClick={() => setProdBy('operator')}>Par opérateur</Button>
              <Button size="sm" variant={prodBy === 'machine' ? 'secondary' : 'ghost'} aria-pressed={prodBy === 'machine'} onClick={() => setProdBy('machine')}>Par machine</Button>
            </div>
          </div>
          <DataTable
            key={prodBy}
            data={prodRows}
            columns={prodColumns}
            loading={operations.isLoading}
            error={operations.error}
            onRetry={() => void operations.refetch()}
            exportFileName={`productivite_${prodBy}`}
            emptyState={<EmptyState icon={Gauge} title="Aucune opération terminée sur la période" />}
          />
          <p className="text-xs text-muted-foreground">Efficacité = temps prévu / temps réel des opérations terminées (100 % = dans les temps).</p>
        </div>
      )}
    </div>
  );
}

function RankChart({ title, description, rows, valueLabel, color, extra }: { title: string; description: string; rows: RankRow[]; valueLabel: string; color: string; extra?: (r: RankRow) => string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent style={{ height: Math.max(160, rows.length * 36 + 24) }}>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Aucune donnée sur la période.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={8}>
              <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis type="number" tickFormatter={(v: number) => formatMoney(v, { compact: true, withCurrency: false })} tick={axisTick} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="label" width={130} tick={axisTick} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: 'hsl(var(--accent) / 0.4)' }}
                contentStyle={tooltipStyle}
                formatter={(v: number, _n: string, item: { payload?: RankRow }) => [
                  `${formatMoney(v)}${item.payload ? ` · ${formatPercent(item.payload.share, 0)}${extra ? ` · ${extra(item.payload)}` : ''}` : ''}`,
                  valueLabel,
                ]}
              />
              <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
