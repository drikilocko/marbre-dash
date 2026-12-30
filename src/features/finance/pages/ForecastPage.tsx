import { createColumnHelper } from '@tanstack/react-table';
import { CalendarClock, Download, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePermissions } from '@/auth';
import { DataTable, ErrorState, LoadingState, notify, PageHeader, StatCard } from '@/components/shared';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useList } from '@/data/hooks';
import { EXPENSE_CATEGORY_LABELS } from '@/domain';
import { exportToExcel } from '@/lib/export';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import {
  buildForecast,
  payableEvents,
  payrollEvents,
  receivableEvents,
  recurringExpenseEvents,
  weeklyFlows,
  type CashEvent,
  type CashEventSource,
} from '../api/forecast';

const SOURCE_LABELS: Record<CashEventSource, string> = {
  facture_client: 'Facture client',
  facture_fournisseur: 'Facture fournisseur',
  charge_recurrente: 'Charge récurrente',
  paie: 'Salaires',
  charges_sociales: 'Charges sociales',
};
const SOURCE_TONES: Record<CashEventSource, BadgeTone> = {
  facture_client: 'success',
  facture_fournisseur: 'danger',
  charge_recurrente: 'warning',
  paie: 'info',
  charges_sociales: 'info',
};

const axisTick = { fill: 'hsl(var(--muted-foreground))', fontSize: 11 };
const tooltipStyle = { background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 10 };
const col = createColumnHelper<CashEvent>();
const HORIZON = 90;

export default function ForecastPage() {
  const { can } = usePermissions();
  const today = todayIso();
  const accounts = useList('cash_accounts');
  const invoices = useList('invoices', { where: { status: ['emise', 'partiellement_payee', 'en_retard'] } }, { enabled: can('invoices.view') });
  const supplierInvoices = useList('supplier_invoices', { where: { status: ['a_payer', 'partiellement_payee', 'en_retard'] } }, { enabled: can('purchases.view') });
  const expenses = useList('expenses');
  const payroll = useList('payroll_runs', undefined, { enabled: can('hr.payroll.view') });
  const [includeOverdue, setIncludeOverdue] = useState(true);
  const [includeRecurring, setIncludeRecurring] = useState(true);

  const loading = accounts.isPending || expenses.isPending || invoices.isLoading || supplierInvoices.isLoading || payroll.isLoading;
  const error = accounts.error ?? expenses.error ?? invoices.error ?? supplierInvoices.error ?? payroll.error;

  const forecast = useMemo(() => {
    const startBalance = (accounts.data ?? []).filter((a) => a.is_active).reduce((s, a) => s + a.balance, 0);
    const events: CashEvent[] = [
      ...receivableEvents(invoices.data ?? [], today, { includeOverdue }),
      ...payableEvents(supplierInvoices.data ?? []),
      ...(includeRecurring ? recurringExpenseEvents(expenses.data ?? [], today, HORIZON, { labels: EXPENSE_CATEGORY_LABELS }) : []),
      ...payrollEvents(payroll.data ?? [], today, HORIZON),
    ];
    return buildForecast({ startBalance, today, days: HORIZON, events });
  }, [accounts.data, invoices.data, supplierInvoices.data, expenses.data, payroll.data, includeOverdue, includeRecurring, today]);
  const weeks = useMemo(() => weeklyFlows(forecast.points), [forecast.points]);

  const columns = useMemo(
    () => [
      col.accessor('date', {
        header: 'Échéance',
        cell: (c) => (
          <span className="flex flex-col">
            <span>{formatDate(c.getValue())}</span>
            {c.row.original.originalDate && <span className="text-xs text-danger">prévue le {formatDate(c.row.original.originalDate)}</span>}
          </span>
        ),
        meta: { mobile: 'secondary' },
      }),
      col.accessor('label', { header: 'Libellé', meta: { mobile: 'primary' } }),
      col.accessor('source', {
        header: 'Origine',
        cell: (c) => <Badge tone={SOURCE_TONES[c.getValue()]}>{SOURCE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'hidden', exportValue: (e) => SOURCE_LABELS[e.source] },
      }),
      col.accessor('amount', {
        header: 'Montant',
        cell: (c) => <span className={c.getValue() < 0 ? 'text-danger' : 'text-success'}>{formatMoney(c.getValue(), { signed: true })}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [],
  );

  const exportAll = async () => {
    try {
      await exportToExcel(
        forecast.points,
        [
          { header: 'Date', value: (p) => p.date },
          { header: 'Encaissements', value: (p) => p.inflow },
          { header: 'Décaissements', value: (p) => p.outflow },
          { header: 'Solde prévisionnel', value: (p) => p.balance },
        ],
        'prevision_tresorerie_90j',
        'Prévision 90 jours',
      );
    } catch (e) {
      notify.error(e, "Échec de l'export");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Prévision de trésorerie"
        description="Solde projeté sur 90 jours : créances, dettes fournisseurs, charges récurrentes et paie."
        icon={TrendingUp}
        primaryAction={{ label: 'Exporter Excel', icon: Download, onClick: () => void exportAll(), permission: 'finance.export' }}
      />
      {loading ? (
        <LoadingState rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => { void accounts.refetch(); void expenses.refetch(); }} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Solde aujourd’hui" value={formatMoney(forecast.startBalance, { compact: true })} icon={Wallet} />
            <StatCard label="Solde à J+90" value={formatMoney(forecast.endBalance, { compact: true })} delta={forecast.startBalance ? ((forecast.endBalance - forecast.startBalance) / Math.abs(forecast.startBalance)) * 100 : null} icon={CalendarClock} />
            <StatCard
              label="Point bas"
              value={formatMoney(forecast.minBalance, { compact: true })}
              icon={TrendingDown}
              hint={forecast.firstNegativeDate ? `découvert le ${formatDate(forecast.firstNegativeDate, 'dayMonth')}` : `le ${formatDate(forecast.minDate, 'dayMonth')}`}
              className={forecast.minBalance < 0 ? 'border-danger/50' : undefined}
            />
            <StatCard label="Entrées / sorties prévues" value={`${formatMoney(forecast.totalIn, { compact: true, withCurrency: false })} / ${formatMoney(forecast.totalOut, { compact: true, withCurrency: false })}`} hint="FCFA" />
          </div>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Solde prévisionnel</CardTitle>
                <CardDescription>Ligne zéro = découvert.</CardDescription>
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex min-h-11 items-center gap-2">
                  <Switch checked={includeOverdue} onCheckedChange={setIncludeOverdue} /> Créances en retard (J+7)
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <Switch checked={includeRecurring} onCheckedChange={setIncludeRecurring} /> Charges récurrentes
                </label>
              </div>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecast.points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="fc-balance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d, 'dayMonth')} tick={axisTick} axisLine={false} tickLine={false} minTickGap={32} />
                  <YAxis tickFormatter={(v: number) => formatMoney(v, { compact: true, withCurrency: false })} tick={axisTick} axisLine={false} tickLine={false} width={60} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(d: string) => formatDate(d, 'long')} formatter={(v: number) => [formatMoney(v), 'Solde']} />
                  <ReferenceLine y={0} stroke="hsl(var(--danger))" strokeDasharray="4 4" />
                  <Area type="stepAfter" dataKey="balance" stroke="hsl(var(--chart-1))" strokeWidth={2} fill="url(#fc-balance)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Flux par semaine</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeks} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="week" tickFormatter={(d: string) => formatDate(d, 'dayMonth')} tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => formatMoney(v, { compact: true, withCurrency: false })} tick={axisTick} axisLine={false} tickLine={false} width={60} />
                  <Tooltip cursor={{ fill: 'hsl(var(--accent) / 0.4)' }} contentStyle={tooltipStyle} labelFormatter={(d: string) => `Semaine du ${formatDate(d, 'medium')}`} formatter={(v: number, name: string) => [formatMoney(v), name]} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar name="Encaissements" dataKey="inflow" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar name="Décaissements" dataKey="outflow" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div>
            <h2 className="mb-3 font-display text-lg font-semibold">Échéancier</h2>
            <DataTable data={forecast.events} columns={columns} exportFileName="echeancier_tresorerie" searchPlaceholder="Rechercher une échéance…" />
          </div>
          <p className="text-xs text-muted-foreground">
            Hypothèses : solde actuel des comptes actifs ; factures clients à l’échéance (retards espérés à J+7) ; factures fournisseurs à l’échéance ;
            charges récurrentes = moyenne des 3 derniers mois complets ; salaires de la dernière paie en fin de mois et cotisations le 15 du mois suivant.
            {!can('hr.payroll.view') && ' La paie n’est pas incluse (droit « Paie » requis).'}
          </p>
        </>
      )}
    </div>
  );
}
