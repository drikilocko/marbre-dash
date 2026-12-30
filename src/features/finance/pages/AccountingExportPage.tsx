import { createColumnHelper } from '@tanstack/react-table';
import { BookOpenCheck, FileSpreadsheet, FileText, RotateCcw, Save, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { usePermission } from '@/auth';
import { DataTable, ErrorState, LoadingState, notify, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from '@/domain';
import { exportToExcel } from '@/lib/export';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { endOfMonth, shiftMonth } from '../api/dates';
import { ACCOUNT_TYPE_LABELS } from '../api/labels';
import {
  buildJournal,
  DEFAULT_SYSCOHADA_MAPPING,
  journalToCsv,
  journalTotals,
  TRANSACTION_CATEGORY_LABELS,
  TREASURY_TYPES,
  syscohadaMappingSchema,
  type JournalLine,
  type SyscohadaMapping,
} from '../api/syscohada';
import { useSyscohadaMapping } from '../hooks/useSyscohadaMapping';

const col = createColumnHelper<JournalLine>();

function download(content: string, fileName: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Export comptable SYSCOHADA (CSV / Excel) + tableau de correspondance des comptes. */
export default function AccountingExportPage() {
  const lastMonth = shiftMonth(todayIso().slice(0, 7), -1);
  const [from, setFrom] = useState(`${lastMonth}-01`);
  const [to, setTo] = useState(endOfMonth(lastMonth));
  const { mapping, loading: mappingLoading } = useSyscohadaMapping();
  const transactions = useList('transactions', { ranges: [{ field: 'occurred_at', gte: from, lte: to }], orderBy: { field: 'occurred_at' } });
  const accounts = useList('cash_accounts');
  const expenses = useList('expenses', { ranges: [{ field: 'expense_date', gte: from, lte: to }] });

  const lines = useMemo(
    () => buildJournal(transactions.data ?? [], accounts.data ?? [], expenses.data ?? [], mapping),
    [transactions.data, accounts.data, expenses.data, mapping],
  );
  const totals = journalTotals(lines);
  const suspense = lines.filter((l) => l.account === mapping.suspense).length;
  const name = `export_syscohada_${from}_${to}`;

  const exportCsv = () => {
    download(journalToCsv(lines), `${name}.csv`, 'text/csv;charset=utf-8');
    notify.success('Export CSV prêt', `${formatNumber(lines.length)} ligne(s) d’écriture.`);
  };
  const exportXlsx = async () => {
    try {
      await exportToExcel(
        lines,
        [
          { header: 'Date', value: (l) => formatDate(l.date) },
          { header: 'Journal', value: (l) => l.journal },
          { header: 'N° pièce', value: (l) => l.piece },
          { header: 'Compte', value: (l) => l.account },
          { header: 'Libellé', value: (l) => l.label },
          { header: 'Débit', value: (l) => l.debit || null },
          { header: 'Crédit', value: (l) => l.credit || null },
        ],
        'export_syscohada',
        'Journal',
      );
    } catch (e) {
      notify.error(e, "Échec de l'export");
    }
  };

  const columns = useMemo(
    () => [
      col.accessor('date', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      col.accessor('journal', { header: 'Journal', cell: (c) => <Badge tone="gold">{c.getValue()}</Badge>, meta: { mobile: 'hidden' } }),
      col.accessor('piece', { header: 'Pièce', meta: { mobile: 'hidden' } }),
      col.accessor('account', {
        header: 'Compte',
        cell: (c) => <span className={c.getValue() === mapping.suspense ? 'num text-warning' : 'num'}>{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor('label', { header: 'Libellé', meta: { mobile: 'hidden' } }),
      col.accessor('debit', { header: 'Débit', cell: (c) => (c.getValue() ? formatMoney(c.getValue(), { withCurrency: false }) : ''), meta: { align: 'right', mobile: 'trailing' } }),
      col.accessor('credit', { header: 'Crédit', cell: (c) => (c.getValue() ? formatMoney(c.getValue(), { withCurrency: false }) : ''), meta: { align: 'right', mobile: 'hidden' } }),
    ],
    [mapping.suspense],
  );

  const loading = transactions.isPending || accounts.isPending || mappingLoading;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Export comptable"
        description="Journal de trésorerie au plan SYSCOHADA (OHADA), en CSV ou Excel, pour le cabinet comptable."
        icon={BookOpenCheck}
        primaryAction={{ label: 'Exporter en CSV', icon: FileText, onClick: exportCsv, permission: 'finance.export' }}
        actions={
          <Button variant="outline" onClick={() => void exportXlsx()} disabled={!lines.length}>
            <FileSpreadsheet /> Excel
          </Button>
        }
      />
      <Tabs defaultValue="journal" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="journal">Journal</TabsTrigger>
          <TabsTrigger value="correspondance">Correspondance des comptes</TabsTrigger>
        </TabsList>
        <TabsContent value="journal" className="flex flex-col gap-4">
          <Card>
            <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Du">
                <Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
              </FormField>
              <FormField label="Au">
                <Input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
              </FormField>
              <div className="flex flex-col justify-end gap-1 text-sm">
                <span className="text-muted-foreground">Total débit / crédit</span>
                <span className="num font-semibold">
                  {formatMoney(totals.debit)} / {formatMoney(totals.credit)}
                </span>
              </div>
              <div className="flex items-end">
                {totals.balanced ? <Badge tone="success">Écritures équilibrées</Badge> : <Badge tone="danger">Déséquilibre</Badge>}
              </div>
            </CardContent>
          </Card>
          {suspense > 0 && (
            <p role="status" className="flex items-center gap-2 rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
              <TriangleAlert className="h-4 w-4 shrink-0" />
              {formatNumber(suspense)} ligne(s) sur le compte d’attente {mapping.suspense} : complétez la correspondance des catégories.
            </p>
          )}
          {loading ? (
            <LoadingState rows={6} />
          ) : transactions.isError ? (
            <ErrorState error={transactions.error} onRetry={() => void transactions.refetch()} />
          ) : (
            <DataTable data={lines} columns={columns} searchPlaceholder="Rechercher un compte, une pièce…" pageSize={50} />
          )}
        </TabsContent>
        <TabsContent value="correspondance">
          <MappingEditor />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MappingEditor() {
  const { mapping, save, shared } = useSyscohadaMapping();
  const canEdit = usePermission('finance.update');
  const accounts = useList('cash_accounts', { orderBy: { field: 'name' } });
  const [draft, setDraft] = useState<SyscohadaMapping>(mapping);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => setDraft(mapping), [mapping]);

  const categories = [...Object.keys(TRANSACTION_CATEGORY_LABELS), ...EXPENSE_CATEGORIES];
  const label = (k: string) => TRANSACTION_CATEGORY_LABELS[k] ?? EXPENSE_CATEGORY_LABELS[k as keyof typeof EXPENSE_CATEGORY_LABELS] ?? k;

  const submit = async () => {
    const parsed = syscohadaMappingSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.'), i.message])));
      notify.error(new Error(parsed.error.issues[0]?.message ?? 'Correspondance invalide'), 'Vérifiez les comptes');
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const where = await save(parsed.data);
      notify.success('Correspondance enregistrée', where === 'partage' ? 'Partagée avec tous les postes.' : 'Enregistrée sur ce poste.');
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  const field = (path: string, value: string, onChange: (v: string) => void, lbl: string) => (
    <FormField key={path} label={lbl} error={errors[path]}>
      <Input inputMode="numeric" value={value} disabled={!canEdit} onChange={(e) => onChange(e.target.value)} />
    </FormField>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-control border border-info/40 bg-info/10 p-3 text-sm text-info">
        Les comptes proposés sont des valeurs par défaut du plan SYSCOHADA révisé : faites-les valider par votre comptable.
        {!shared && ' Avec ce rôle, la correspondance est enregistrée sur ce poste uniquement.'}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Trésorerie et tiers</CardTitle>
            <CardDescription>Journal et compte par type de compte de trésorerie.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {TREASURY_TYPES.map((t) => (
              <div key={t} className="grid grid-cols-[1fr_6rem] gap-3">
                {field(`treasury.${t}`, draft.treasury[t] ?? '', (v) => setDraft({ ...draft, treasury: { ...draft.treasury, [t]: v } }), `Compte ${ACCOUNT_TYPE_LABELS[t]}`)}
                <FormField label="Journal" error={errors[`journals.${t}`]}>
                  <Input value={draft.journals[t] ?? ''} maxLength={4} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, journals: { ...draft.journals, [t]: e.target.value.toUpperCase() } })} />
                </FormField>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {field('clients', draft.clients, (v) => setDraft({ ...draft, clients: v }), 'Clients')}
              {field('suppliers', draft.suppliers, (v) => setDraft({ ...draft, suppliers: v }), 'Fournisseurs')}
              {field('internalTransfer', draft.internalTransfer, (v) => setDraft({ ...draft, internalTransfer: v }), 'Virements internes')}
              {field('suspense', draft.suspense, (v) => setDraft({ ...draft, suspense: v }), 'Compte d’attente')}
            </div>
            {(accounts.data ?? []).length > 0 && (
              <div className="flex flex-col gap-3 border-t border-border pt-4">
                <p className="text-sm font-medium">Compte précis par caisse / banque (facultatif)</p>
                {(accounts.data ?? []).map((a) =>
                  field(`accountOverrides.${a.id}`, draft.accountOverrides[a.id] ?? '', (v) => {
                    const next = { ...draft.accountOverrides };
                    if (v.trim()) next[a.id] = v;
                    else delete next[a.id];
                    setDraft({ ...draft, accountOverrides: next });
                  }, a.name),
                )}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Catégories</CardTitle>
            <CardDescription>Compte de contrepartie de chaque catégorie de mouvement ou de dépense.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {categories.map((c) => field(`categories.${c}`, draft.categories[c] ?? '', (v) => setDraft({ ...draft, categories: { ...draft.categories, [c]: v } }), label(c)))}
          </CardContent>
        </Card>
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="secondary" loading={saving} onClick={() => void submit()}>
            <Save /> Enregistrer la correspondance
          </Button>
          <Button size="lg" variant="outline" onClick={() => setDraft(DEFAULT_SYSCOHADA_MAPPING)}>
            <RotateCcw /> Valeurs par défaut
          </Button>
        </div>
      )}
    </div>
  );
}
