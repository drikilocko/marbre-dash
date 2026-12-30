import { createColumnHelper } from '@tanstack/react-table';
import { Scale } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePermissions } from '@/auth';
import { DataTable, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import { EXPENSE_CATEGORY_LABELS, PROJECT_TYPE_LABELS, type ProjectType } from '@/domain';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { PERIOD_LABELS, periodRange, variation } from '@/lib/period';
import { useUiStore } from '@/stores/ui';
import { computePnl, marginsByMaterial, marginsByProject, marginsBySalesRep, type MarginRow } from '../api/pnl';

const col = createColumnHelper<MarginRow>();
type Axis = 'matiere' | 'client' | 'type' | 'commercial';
const AXES: { id: Axis; label: string }[] = [
  { id: 'matiere', label: 'Par matière' },
  { id: 'client', label: 'Par client' },
  { id: 'type', label: 'Par type de projet' },
  { id: 'commercial', label: 'Par commercial' },
];

export default function PnlPage() {
  const { can } = usePermissions();
  const period = useUiStore((s) => s.period);
  const { current, previous } = useMemo(() => periodRange(period), [period]);
  const invoices = useList('invoices');
  const supplierInvoices = useList('supplier_invoices', undefined, { enabled: can('purchases.view') });
  const expenses = useList('expenses');
  const payroll = useList('payroll_runs', undefined, { enabled: can('hr.payroll.view') });
  const projects = useList('projects');
  const quotes = useList('quotes', { where: { status: 'accepte' } });
  const lines = useList('quote_lines');
  const materials = useList('materials');
  const clients = useList('clients');
  const employees = useList('employees');
  const settings = useList('settings', { where: { key: 'tax' } }, { enabled: can('system.settings.view') });
  const vat = (settings.data?.[0]?.value as { vat_rate?: number } | undefined)?.vat_rate ?? 18;
  const [axis, setAxis] = useState<Axis>('matiere');

  const loading = invoices.isPending || expenses.isPending || projects.isPending;
  const error = invoices.error ?? expenses.error ?? projects.error;

  const data = useMemo(
    () => ({
      invoices: invoices.data ?? [],
      supplierInvoices: supplierInvoices.data ?? [],
      expenses: expenses.data ?? [],
      payrollRuns: payroll.data ?? [],
    }),
    [invoices.data, supplierInvoices.data, expenses.data, payroll.data],
  );
  const pnl = useMemo(() => computePnl(data, current, EXPENSE_CATEGORY_LABELS, vat), [data, current, vat]);
  const prev = useMemo(() => computePnl(data, previous, EXPENSE_CATEGORY_LABELS, vat), [data, previous, vat]);

  const margins = useMemo(() => {
    const matName = new Map((materials.data ?? []).map((m) => [m.id, m.name]));
    const cliName = new Map((clients.data ?? []).map((c) => [c.id, c.name]));
    const empName = new Map((employees.data ?? []).map((e) => [e.id, `${e.first_name} ${e.last_name}`]));
    switch (axis) {
      case 'matiere':
        return marginsByMaterial(quotes.data ?? [], lines.data ?? [], current, (id) => matName.get(id) ?? 'Matière');
      case 'client':
        return marginsByProject(projects.data ?? [], current, 'client', (id) => cliName.get(id) ?? 'Client');
      case 'type':
        return marginsByProject(projects.data ?? [], current, 'type', (k) => PROJECT_TYPE_LABELS[k as ProjectType] ?? k);
      case 'commercial':
        return marginsBySalesRep(quotes.data ?? [], current, (id) => empName.get(id) ?? 'Commercial');
    }
  }, [axis, quotes.data, lines.data, projects.data, materials.data, clients.data, employees.data, current]);

  const columns = useMemo(
    () => [
      col.accessor('label', { header: AXES.find((a) => a.id === axis)!.label.replace('Par ', '').replace(/^./, (c) => c.toUpperCase()), cell: (c) => <span className="font-medium">{c.getValue()}</span>, meta: { mobile: 'primary' } }),
      col.accessor('count', { header: axis === 'matiere' ? 'Lignes' : axis === 'commercial' ? 'Devis' : 'Projets', cell: (c) => formatNumber(c.getValue()), meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('revenue', { header: 'Ventes HT', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'secondary' } }),
      col.accessor('cost', { header: 'Coût', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('margin', { header: 'Marge', cell: (c) => <span className={cn(c.getValue() < 0 && 'text-danger')}>{formatMoney(c.getValue())}</span>, meta: { align: 'right', mobile: 'trailing' } }),
      col.accessor((r) => r.marginRate ?? 0, { id: 'rate', header: 'Taux', cell: (c) => formatPercent(c.row.original.marginRate), meta: { align: 'right', mobile: 'hidden' } }),
    ],
    [axis],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Compte de résultat"
        description={`Résultat simplifié et marges · ${PERIOD_LABELS[period].toLowerCase()} (sélecteur de période en haut)`}
        icon={Scale}
      />
      {loading ? (
        <LoadingState rows={8} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void invoices.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Chiffre d’affaires HT" value={formatMoney(pnl.revenue, { compact: true })} delta={variation(pnl.revenue, prev.revenue)} />
            <StatCard label="Marge brute" value={formatMoney(pnl.grossMargin, { compact: true })} delta={variation(pnl.grossMargin, prev.grossMargin)} hint={formatPercent(pnl.revenue ? (pnl.grossMargin / pnl.revenue) * 100 : null)} />
            <StatCard label="Charges de personnel" value={formatMoney(pnl.personnel, { compact: true })} delta={variation(pnl.personnel, prev.personnel)} higherIsBetter={false} />
            <StatCard label="Résultat" value={formatMoney(pnl.result, { compact: true })} delta={variation(pnl.result, prev.result)} hint={formatPercent(pnl.resultRate)} className={pnl.result < 0 ? 'border-danger/50' : undefined} />
          </div>
          <Tabs defaultValue="resultat" className="flex flex-col gap-4">
            <TabsList className="self-start">
              <TabsTrigger value="resultat">Compte de résultat</TabsTrigger>
              <TabsTrigger value="marges">Marges</TabsTrigger>
            </TabsList>
            <TabsContent value="resultat">
              <Card>
                <CardHeader>
                  <CardTitle>Compte de résultat simplifié</CardTitle>
                  <CardDescription>
                    Indicatif, hors stocks et amortissements. Achats fournisseurs ramenés en HT (TVA {formatPercent(vat, 0)}).
                    {!can('hr.payroll.view') && ' Charges de personnel non visibles avec ce rôle.'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="h-10 text-left font-medium">Poste</th>
                        <th className="text-right font-medium">Période</th>
                        <th className="hidden text-right font-medium sm:table-cell">Précédente</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pnl.lines.map((l) => {
                        const subtotal = ['grossMargin', 'valueAdded', 'result'].includes(l.key);
                        const p = prev.lines.find((x) => x.key === l.key);
                        return [
                          <tr key={l.key} className={cn('border-b border-border/50', subtotal && 'bg-muted/30 font-semibold')}>
                            <th scope="row" className="h-11 text-left font-[inherit]">{l.label}</th>
                            <td className={cn('num text-right', l.key === 'result' && (l.amount < 0 ? 'text-danger' : 'text-success'))}>{formatMoney(l.amount)}</td>
                            <td className="num hidden text-right text-muted-foreground sm:table-cell">{formatMoney(p?.amount)}</td>
                          </tr>,
                          ...(l.details ?? []).map((d) => (
                            <tr key={`${l.key}-${d.label}`} className="text-muted-foreground">
                              <th scope="row" className="h-8 pl-6 text-left text-xs font-normal">{d.label}</th>
                              <td className="num text-right text-xs">{formatMoney(d.amount)}</td>
                              <td className="hidden sm:table-cell" />
                            </tr>
                          )),
                        ];
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="marges" className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1" role="group" aria-label="Axe d’analyse">
                {AXES.map((a) => (
                  <Button key={a.id} size="sm" variant={axis === a.id ? 'secondary' : 'ghost'} aria-pressed={axis === a.id} onClick={() => setAxis(a.id)}>
                    {a.label}
                  </Button>
                ))}
              </div>
              <DataTable data={margins} columns={columns} loading={quotes.isPending || lines.isPending} exportFileName={`marges_${axis}`} />
              <p className="text-xs text-muted-foreground">
                Matière et commercial : devis acceptés de la période (prix − coût de revient). Client et type : projets démarrés sur la période (prix de vente − coûts réels).
              </p>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
