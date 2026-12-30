import { createColumnHelper } from '@tanstack/react-table';
import { useQueryClient } from '@tanstack/react-query';
import { CreditCard, FileText, Paperclip, Plus, Receipt } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Can, usePermissions } from '@/auth';
import { DataTable, EmptyState, notify, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import { EXPENSE_CATEGORY_LABELS, PAYMENT_METHOD_LABELS, type Expense } from '@/domain';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { inRange, lastMonths, PERIOD_LABELS, periodRange, variation } from '@/lib/period';
import { useUiStore } from '@/stores/ui';
import { attachToExpense } from '../api/attachments';
import { ExpenseFormSheet } from '../components/ExpenseFormSheet';

const col = createColumnHelper<Expense>();

export default function ExpensesPage() {
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const period = useUiStore((s) => s.period);
  const { current: cur, previous: prev } = useMemo(() => periodRange(period), [period]);
  const expenses = useList('expenses', { orderBy: { field: 'expense_date', direction: 'desc' } });
  const accounts = useList('cash_accounts', { orderBy: { field: 'name' } });
  const docs = useList('documents', { where: { entity: 'expenses' } });
  const [detail, setDetail] = useState<Expense | null>(null);
  const sheetOpen = params.get('nouveau') === '1';
  const setSheet = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set('nouveau', '1');
    else next.delete('nouveau');
    setParams(next, { replace: true });
  };

  const all = useMemo(() => expenses.data ?? [], [expenses.data]);
  const current = useMemo(() => all.filter((e) => inRange(e.expense_date, cur)), [all, cur]);
  const previousTotal = useMemo(() => all.filter((e) => inRange(e.expense_date, prev)).reduce((s, e) => s + e.amount, 0), [all, prev]);
  const total = current.reduce((s, e) => s + e.amount, 0);
  const byCategory = useMemo(() => {
    const m = new Map<Expense['category'], number>();
    for (const e of current) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [current]);
  const monthly = useMemo(() => {
    const months = lastMonths(12);
    return months.map((m) => ({ month: m, total: all.filter((e) => e.expense_date.startsWith(m)).reduce((s, e) => s + e.amount, 0) }));
  }, [all]);
  const docCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of docs.data ?? []) m.set(d.entity_id, (m.get(d.entity_id) ?? 0) + 1);
    return m;
  }, [docs.data]);
  const accountName = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data]);

  const columns = useMemo(
    () => [
      col.accessor('expense_date', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      col.accessor('label', { header: 'Libellé', cell: (c) => <span className="font-medium">{c.getValue()}</span>, meta: { mobile: 'primary' } }),
      col.accessor((e) => EXPENSE_CATEGORY_LABELS[e.category], { id: 'category', header: 'Catégorie', cell: (c) => <Badge tone="gold">{c.getValue()}</Badge>, meta: { mobile: 'hidden' } }),
      col.accessor((e) => (e.cash_account_id ? (accountName.get(e.cash_account_id) ?? '—') : 'Non payé'), { id: 'account', header: 'Compte', meta: { mobile: 'hidden' } }),
      col.accessor((e) => e.syscohada_account ?? '', { id: 'syscohada', header: 'Compte SYSCOHADA', meta: { mobile: 'hidden' } }),
      col.accessor((e) => docCount.get(e.id) ?? 0, {
        id: 'docs',
        header: 'Pièces',
        cell: (c) => (c.getValue() ? <span className="inline-flex items-center gap-1 text-primary-ink"><Paperclip className="h-3.5 w-3.5" /><span className="num">{c.getValue()}</span></span> : <span className="text-muted-foreground">—</span>),
        meta: { mobile: 'hidden', align: 'center' },
      }),
      col.accessor('amount', { header: 'Montant', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'trailing' } }),
    ],
    [accountName, docCount],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dépenses"
        description={`Charges par catégorie, avec justificatifs · ${PERIOD_LABELS[period].toLowerCase()}`}
        icon={CreditCard}
        primaryAction={{ label: 'Nouvelle dépense', icon: Plus, onClick: () => setSheet(true), permission: 'finance.create' }}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total de la période" value={formatMoney(total, { compact: true })} icon={Receipt} delta={variation(total, previousTotal)} higherIsBetter={false} loading={expenses.isPending} trend={monthly.map((m) => m.total)} />
        <StatCard label="Nombre de dépenses" value={formatNumber(current.length)} loading={expenses.isPending} />
        <StatCard label="1er poste" value={byCategory[0] ? EXPENSE_CATEGORY_LABELS[byCategory[0][0]] : '—'} hint={byCategory[0] ? formatPercent(total ? (byCategory[0][1] / total) * 100 : null, 0) : undefined} loading={expenses.isPending} />
        <StatCard label="Sans justificatif" value={formatNumber(current.filter((e) => !docCount.get(e.id)).length)} higherIsBetter={false} loading={expenses.isPending || docs.isPending} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Par catégorie</CardTitle>
          </CardHeader>
          <CardContent>
            {byCategory.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Aucune dépense sur la période.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {byCategory.map(([cat, amount]) => (
                  <li key={cat} className="flex flex-col gap-1">
                    <span className="flex justify-between text-sm">
                      <span>{EXPENSE_CATEGORY_LABELS[cat]}</span>
                      <span className="num">{formatMoney(amount)}</span>
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(amount / byCategory[0]![1]) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>12 derniers mois</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <XAxis dataKey="month" tickFormatter={(m: string) => formatDate(`${m}-01`, 'monthShort')} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => formatMoney(v, { compact: true, withCurrency: false })} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--accent) / 0.4)' }}
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 10 }}
                  labelFormatter={(m: string) => formatDate(`${m}-01`, 'month')}
                  formatter={(v: number) => [formatMoney(v), 'Dépenses']}
                />
                <Bar dataKey="total" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={current}
        columns={columns}
        loading={expenses.isPending}
        error={expenses.error}
        onRetry={() => void expenses.refetch()}
        onRowClick={setDetail}
        exportFileName="depenses"
        emptyState={<EmptyState icon={Receipt} title="Aucune dépense sur la période" description="Changez la période en haut de l’écran ou saisissez une dépense." action={can('finance.create') ? <Button variant="outline" onClick={() => setSheet(true)}><Plus /> Nouvelle dépense</Button> : undefined} />}
      />

      <ExpenseFormSheet open={sheetOpen} onOpenChange={setSheet} accounts={accounts.data ?? []} />
      <ExpenseDetail expense={detail} onClose={() => setDetail(null)} accountName={(id) => (id ? (accountName.get(id) ?? '—') : 'Non payé')} />
    </div>
  );
}

function ExpenseDetail({ expense, onClose, accountName }: { expense: Expense | null; onClose: () => void; accountName: (id: string | null) => string }) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const docs = useList('documents', { where: { entity: 'expenses', entity_id: expense?.id ?? '' } }, { enabled: !!expense });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const add = async (files: FileList | null) => {
    if (!expense || !files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) await attachToExpense(ds, expense.id, f);
      await qc.invalidateQueries({ queryKey: ['documents'] });
      notify.success('Justificatif ajouté');
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <Sheet open={!!expense} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right">
        {expense && (
          <>
            <div className="pr-10">
              <SheetTitle className="font-display text-lg font-semibold">{expense.label}</SheetTitle>
              <SheetDescription className="text-sm text-muted-foreground">{EXPENSE_CATEGORY_LABELS[expense.category]} · {formatDate(expense.expense_date, 'long')}</SheetDescription>
            </div>
            <p className="num font-display text-3xl font-semibold">{formatMoney(expense.amount)}</p>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">Compte</dt><dd>{accountName(expense.cash_account_id)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Paiement</dt><dd>{PAYMENT_METHOD_LABELS[expense.payment_method]}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Référence</dt><dd>{expense.reference ?? '—'}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Compte SYSCOHADA</dt><dd className="num">{expense.syscohada_account ?? '—'}</dd></div>
            </dl>
            {expense.notes && <p className="text-sm text-muted-foreground">{expense.notes}</p>}
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-sm font-semibold">Justificatifs</h3>
              {(docs.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune pièce jointe.</p>
              ) : (
                <ul className="grid grid-cols-2 gap-2">
                  {(docs.data ?? []).map((d) => (
                    <li key={d.id}>
                      <a href={d.storage_path} download={d.name} className="block overflow-hidden rounded-control border border-border">
                        {d.mime_type.startsWith('image/') ? (
                          <img src={d.storage_path} alt={d.name} className="aspect-[4/3] w-full object-cover" />
                        ) : (
                          <span className="flex aspect-[4/3] items-center justify-center"><FileText className="h-8 w-8 text-primary-ink" /></span>
                        )}
                        <span className="block truncate px-2 py-1 text-xs">{d.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <Can I="documents.create">
                <input ref={input} type="file" multiple accept="image/*,application/pdf" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void add(e.target.files)} />
                <Button variant="outline" loading={busy} onClick={() => input.current?.click()}>
                  <Paperclip /> Ajouter un justificatif
                </Button>
              </Can>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
