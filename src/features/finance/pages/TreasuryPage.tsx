import { createColumnHelper } from '@tanstack/react-table';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCheck, Landmark, Plus, Smartphone, Trash2, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, ErrorState, LoadingState, notify, PageHeader, useConfirm } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import type { CashAccount, Transaction } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { ACCOUNT_TYPE_LABELS, categoryLabel, TRANSACTION_TYPE_LABELS } from '../api/labels';
import { balanceEffect, removeTransaction, restoreTransaction, setReconciled } from '../api/treasury';
import { NativeSelect } from '../components/NativeSelect';
import { TransactionFormSheet } from '../components/TransactionFormSheet';

const ICONS: Record<CashAccount['type'], typeof Wallet> = { caisse: Wallet, banque: Landmark, mobile_money: Smartphone };
const col = createColumnHelper<Transaction>();

export default function TreasuryPage() {
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const accounts = useList('cash_accounts', { orderBy: { field: 'name' } });
  const transactions = useList('transactions', { orderBy: { field: 'occurred_at', direction: 'desc' } });
  const [accountFilter, setAccountFilter] = useState<string>('');
  const sheetOpen = params.get('nouveau') === '1';
  const setSheet = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set('nouveau', '1');
    else next.delete('nouveau');
    setParams(next, { replace: true });
  };

  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  const accountName = useMemo(() => new Map(accountList.map((a) => [a.id, a.name])), [accountList]);
  const total = accountList.filter((a) => a.is_active).reduce((s, a) => s + a.balance, 0);
  const rows = useMemo(
    () => (transactions.data ?? []).filter((t) => !accountFilter || t.cash_account_id === accountFilter || t.counterpart_account_id === accountFilter),
    [transactions.data, accountFilter],
  );

  const ds = useDataSource();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: ['transactions'] }), qc.invalidateQueries({ queryKey: ['cash_accounts'] })]);
  const del = async (t: Transaction) => {
    if (t.payment_id || t.expense_id || t.supplier_invoice_id) {
      notify.info('Mouvement lié', 'Supprimez-le depuis le paiement, la dépense ou la facture d’origine.');
      return;
    }
    if (!(await confirm({ title: 'Supprimer ce mouvement ?', description: 'Le solde du compte sera corrigé.', destructive: true, confirmLabel: 'Supprimer' }))) return;
    try {
      await removeTransaction(ds, t);
      await refresh();
      notify.undoable('Mouvement supprimé', () => void restoreTransaction(ds, t).then(refresh));
    } catch (e) {
      notify.error(e);
    }
  };

  const columns = useMemo(
    () => [
      col.accessor('occurred_at', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      col.accessor('label', {
        header: 'Libellé',
        cell: (c) => (
          <span className="flex flex-col">
            <span className="font-medium">{c.getValue()}</span>
            {c.row.original.reference && <span className="text-xs text-muted-foreground">{c.row.original.reference}</span>}
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor((t) => accountName.get(t.cash_account_id) ?? '—', { id: 'account', header: 'Compte', meta: { mobile: 'hidden' } }),
      col.accessor((t) => categoryLabel(t.category), { id: 'category', header: 'Catégorie', meta: { mobile: 'hidden' } }),
      col.accessor('type', {
        header: 'Type',
        cell: (c) => <Badge tone={c.getValue() === 'encaissement' ? 'success' : c.getValue() === 'decaissement' ? 'danger' : 'info'}>{TRANSACTION_TYPE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'hidden', exportValue: (t) => TRANSACTION_TYPE_LABELS[t.type] },
      }),
      col.accessor('reconciled', {
        header: 'Rapproché',
        cell: (c) => (c.getValue() ? <CheckCheck className="h-4 w-4 text-success" aria-label="Rapproché" /> : <span className="text-muted-foreground">—</span>),
        meta: { mobile: 'hidden', align: 'center', exportValue: (t) => (t.reconciled ? 'Oui' : 'Non') },
      }),
      col.accessor((t) => (accountFilter ? balanceEffect(t, accountFilter) : t.type === 'decaissement' ? -t.amount : t.amount), {
        id: 'amount',
        header: 'Montant',
        cell: (c) => <span className={cn('num font-medium', c.getValue() < 0 ? 'text-danger' : 'text-success')}>{formatMoney(c.getValue(), { signed: true })}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      col.display({
        id: 'actions',
        header: '',
        cell: (c) =>
          can('finance.delete') ? (
            <Button variant="ghost" size="icon-sm" aria-label="Supprimer le mouvement" onClick={(e) => { e.stopPropagation(); void del(c.row.original); }}>
              <Trash2 />
            </Button>
          ) : null,
        meta: { mobile: 'hidden' },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accountName, accountFilter, can],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trésorerie"
        description="Caisses, banques et Mobile Money, mouvements et rapprochement."
        icon={Landmark}
        primaryAction={{ label: 'Nouveau mouvement', icon: Plus, onClick: () => setSheet(true), permission: 'finance.create' }}
      />

      {accounts.isPending ? (
        <LoadingState rows={2} />
      ) : accounts.isError ? (
        <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : accountList.length === 0 ? (
        <Card>
          <EmptyState icon={Banknote} title="Aucun compte de trésorerie" description="Les comptes de caisse et de banque sont créés par l’administrateur dans les données de référence." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Card className="col-span-2 flex flex-col justify-between gap-2 border-primary/30 p-4 lg:col-span-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Trésorerie totale</span>
            <span className={cn('num font-display text-2xl font-semibold', total < 0 && 'text-danger')}>{formatMoney(total, { compact: true })}</span>
          </Card>
          {accountList.map((a) => {
            const Icon = ICONS[a.type];
            const active = accountFilter === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setAccountFilter(active ? '' : a.id)}
                aria-pressed={active}
                className={cn('glass card-hover flex flex-col gap-2 rounded-card p-4 text-left', active && 'border-primary')}
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Icon className="h-4 w-4 text-primary-ink" /> {ACCOUNT_TYPE_LABELS[a.type]}
                </span>
                <span className="truncate text-sm font-medium">{a.name}</span>
                <span className={cn('num font-display text-lg font-semibold', a.balance < 0 && 'text-danger')}>{formatMoney(a.balance)}</span>
              </button>
            );
          })}
        </div>
      )}

      <Tabs defaultValue="mouvements" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="mouvements">Mouvements</TabsTrigger>
          <TabsTrigger value="rapprochement">Rapprochement</TabsTrigger>
        </TabsList>
        <TabsContent value="mouvements">
          <DataTable
            data={rows}
            columns={columns}
            loading={transactions.isPending}
            error={transactions.error}
            onRetry={() => void transactions.refetch()}
            exportFileName="mouvements_tresorerie"
            searchPlaceholder="Rechercher un libellé, une référence…"
            toolbar={
              accountFilter ? (
                <Button size="sm" variant="secondary" onClick={() => setAccountFilter('')}>
                  {accountName.get(accountFilter)} ✕
                </Button>
              ) : undefined
            }
            emptyState={<EmptyState icon={Banknote} title="Aucun mouvement" action={can('finance.create') ? <Button variant="outline" onClick={() => setSheet(true)}><Plus /> Nouveau mouvement</Button> : undefined} />}
          />
        </TabsContent>
        <TabsContent value="rapprochement">
          <Reconciliation accounts={accountList} transactions={transactions.data ?? []} loading={transactions.isPending} />
        </TabsContent>
      </Tabs>

      <TransactionFormSheet open={sheetOpen} onOpenChange={setSheet} accounts={accountList} defaultAccountId={accountFilter || undefined} />
    </div>
  );
}

/** Rapprochement bancaire : cocher les mouvements présents sur le relevé et contrôler l'écart. */
function Reconciliation({ accounts, transactions, loading }: { accounts: CashAccount[]; transactions: Transaction[]; loading: boolean }) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const banks = accounts.filter((a) => a.type !== 'caisse');
  const [accountId, setAccountId] = useState('');
  const current = accountId || banks[0]?.id || accounts[0]?.id || '';
  const account = accounts.find((a) => a.id === current);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statement, setStatement] = useState('');
  const [saving, setSaving] = useState(false);

  const list = transactions.filter((t) => t.cash_account_id === current || t.counterpart_account_id === current);
  const pending = list.filter((t) => !t.reconciled).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  const reconciledBalance = account
    ? list.filter((t) => t.reconciled).reduce((s, t) => s + balanceEffect(t, current), account.opening_balance)
    : 0;
  const selectedTotal = pending.filter((t) => selected.has(t.id)).reduce((s, t) => s + balanceEffect(t, current), 0);
  const expected = reconciledBalance + selectedTotal;
  const statementValue = statement.trim() === '' ? null : Number(statement.replace(/\s/g, ''));
  const gap = statementValue === null || Number.isNaN(statementValue) ? null : statementValue - expected;

  const save = async () => {
    setSaving(true);
    try {
      await setReconciled(ds, [...selected], true);
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      notify.success(`${formatNumber(selected.size)} mouvement(s) rapproché(s)`);
      setSelected(new Set());
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState rows={5} />;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle>Relevé</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FormField label="Compte">
            <NativeSelect
              value={current}
              onChange={(e) => {
                setAccountId(e.target.value);
                setSelected(new Set());
              }}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
          </FormField>
          <FormField label="Solde du relevé" hint="Saisissez le solde final indiqué par la banque.">
            <Input inputMode="numeric" value={statement} onChange={(e) => setStatement(e.target.value)} end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>} />
          </FormField>
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Solde déjà rapproché</dt><dd className="num">{formatMoney(reconciledBalance)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Sélection</dt><dd className="num">{formatMoney(selectedTotal, { signed: true })}</dd></div>
            <div className="flex justify-between border-t border-border pt-2 font-medium"><dt>Solde attendu</dt><dd className="num">{formatMoney(expected)}</dd></div>
            {gap !== null && (
              <div className={cn('flex justify-between font-semibold', gap === 0 ? 'text-success' : 'text-danger')}>
                <dt>Écart</dt>
                <dd className="num">{gap === 0 ? 'Aucun écart ✓' : formatMoney(gap, { signed: true })}</dd>
              </div>
            )}
          </dl>
          {can('finance.update') && (
            <Button size="lg" variant="secondary" onClick={() => void save()} disabled={!selected.size} loading={saving}>
              <CheckCheck /> Rapprocher la sélection
            </Button>
          )}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>
            À rapprocher <span className="num text-sm font-normal text-muted-foreground">({formatNumber(pending.length)})</span>
          </CardTitle>
        </CardHeader>
        {pending.length === 0 ? (
          <EmptyState icon={CheckCheck} title="Tout est rapproché" description="Aucun mouvement en attente sur ce compte." />
        ) : (
          <ul className="max-h-[60dvh] divide-y divide-border/60 overflow-y-auto">
            {pending.map((t) => {
              const v = balanceEffect(t, current);
              return (
                <li key={t.id}>
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 hover:bg-accent/40">
                    <Checkbox
                      checked={selected.has(t.id)}
                      disabled={!can('finance.update')}
                      onCheckedChange={(on) => {
                        const next = new Set(selected);
                        if (on) next.add(t.id);
                        else next.delete(t.id);
                        setSelected(next);
                      }}
                      aria-label={`Rapprocher ${t.label}`}
                    />
                    <span className="num w-24 shrink-0 text-xs text-muted-foreground">{formatDate(t.occurred_at)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{t.label}</span>
                    <span className={cn('num text-sm font-medium', v < 0 ? 'text-danger' : 'text-success')}>{formatMoney(v, { signed: true })}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
