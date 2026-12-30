import { createColumnHelper } from '@tanstack/react-table';
import { AlarmClock, BellRing, ClipboardList, Receipt, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard, notify } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useList } from '@/data';
import { INVOICE_STATUS_LABELS, type CreditNote, type Invoice } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { expectedReminderLevel } from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { FilterChips } from '../components/FilterChips';
import { InvoiceStatusBadge } from '../components/StatusBadge';
import { useClientIndex } from '../hooks/useLookups';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { INVOICE_TYPE_LABELS, effectiveInvoiceStatus, isUnpaid, overdueDays } from '../lib/labels';

type Filter = 'all' | 'unpaid' | 'late' | 'credit';
const col = createColumnHelper<Invoice>();
const ccol = createColumnHelper<CreditNote>();

export default function InvoicesPage() {
  const navigate = useNavigate();
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const canRemind = usePermission('invoices.update');
  const [filter, setFilter] = useState<Filter>('all');
  const [reminding, setReminding] = useState<string | null>(null);
  const invoices = useList('invoices', { orderBy: { field: 'issue_date', direction: 'desc' } });
  const credits = useList('credit_notes', { orderBy: { field: 'issue_date', direction: 'desc' } });
  const clients = useClientIndex();
  const today = todayIso();

  const creditByInvoice = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of credits.data ?? [])
      if (c.status !== 'rembourse') m.set(c.invoice_id, (m.get(c.invoice_id) ?? 0) + c.amount);
    return m;
  }, [credits.data]);
  const due = (i: Invoice) =>
    Math.max(0, i.total - i.amount_paid - (creditByInvoice.get(i.id) ?? 0));

  const all = invoices.data ?? [];
  const unpaid = all.filter((i) => isUnpaid(i) && due(i) > 0);
  const late = unpaid.filter((i) => overdueDays(i, today) > 0);
  const rows = filter === 'unpaid' ? unpaid : filter === 'late' ? late : all;
  const reminderDue = (i: Invoice) =>
    expectedReminderLevel(overdueDays(i, today), settings.reminderLevels) > i.reminder_level;

  const remind = async (inv: Invoice) => {
    setReminding(inv.id);
    try {
      await service.remind(inv, today);
      notify.success(
        `Relance n° ${inv.reminder_level + 1} enregistrée`,
        `${inv.number} · ${clients.name(inv.client_id)}`,
      );
    } catch (e) {
      notify.error(e, 'Relance impossible');
    } finally {
      setReminding(null);
    }
  };

  const columns = useMemo(
    () => [
      col.accessor('number', {
        header: 'N°',
        cell: (c) => <span className="num font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((i) => clients.name(i.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'secondary' },
      }),
      col.accessor((i) => INVOICE_TYPE_LABELS[i.type], {
        id: 'type',
        header: 'Type',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('issue_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('due_date', {
        header: 'Échéance',
        cell: (c) => {
          const d = overdueDays(c.row.original, today);
          return (
            <span className={d > 0 ? 'text-danger' : undefined}>
              {formatDate(c.getValue())}
              {d > 0 && <span className="num ml-1 text-xs">(+{formatNumber(d)} j)</span>}
            </span>
          );
        },
        meta: { mobile: 'hidden' },
      }),
      col.accessor('total', {
        header: 'TTC',
        cell: (c) => <span className="num">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor((i) => due(i), {
        id: 'due',
        header: 'Reste dû',
        cell: (c) => (
          <span className={c.getValue() > 0 ? 'num font-medium' : 'num text-muted-foreground'}>
            {formatMoney(c.getValue())}
          </span>
        ),
        meta: { align: 'right', mobile: 'trailing' },
      }),
      col.accessor((i) => effectiveInvoiceStatus(i, today), {
        id: 'status',
        header: 'Statut',
        cell: (c) => (
          <span className="inline-flex flex-wrap items-center gap-1">
            <InvoiceStatusBadge status={c.getValue()} />
            {c.row.original.reminder_level > 0 && (
              <Badge tone="neutral">R{c.row.original.reminder_level}</Badge>
            )}
          </span>
        ),
        meta: {
          mobile: 'hidden',
          exportValue: (i) => INVOICE_STATUS_LABELS[effectiveInvoiceStatus(i, today)],
        },
      }),
      ...(canRemind && filter !== 'all'
        ? [
            col.display({
              id: 'remind',
              header: 'Relance',
              cell: (c) =>
                overdueDays(c.row.original, today) > 0 ? (
                  <Button
                    size="sm"
                    variant={reminderDue(c.row.original) ? 'primary' : 'outline'}
                    loading={reminding === c.row.original.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      void remind(c.row.original);
                    }}
                  >
                    <BellRing /> R{c.row.original.reminder_level + 1}
                  </Button>
                ) : null,
              meta: { mobile: 'hidden', label: 'Relance' },
            }),
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients.map, creditByInvoice, today, canRemind, filter, reminding, settings.reminderLevels],
  );

  const creditColumns = useMemo(
    () => [
      ccol.accessor('number', {
        header: 'N°',
        cell: (c) => <span className="num font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      ccol.accessor((c) => clients.name(c.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'secondary' },
      }),
      ccol.accessor((c) => all.find((i) => i.id === c.invoice_id)?.number ?? '—', {
        id: 'invoice',
        header: 'Facture',
        meta: { mobile: 'hidden' },
      }),
      ccol.accessor('issue_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      ccol.accessor('reason', { header: 'Motif', meta: { mobile: 'hidden' } }),
      ccol.accessor('amount', {
        header: 'Montant',
        cell: (c) => <span className="num">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients.map, invoices.data],
  );

  const totalUnpaid = unpaid.reduce((s, i) => s + due(i), 0);
  const totalLate = late.reduce((s, i) => s + due(i), 0);
  const toRemind = late.filter(reminderDue).length;

  return (
    <div>
      <PageHeader
        title="Factures"
        description="Acomptes, situations, factures finales et avoirs — numérotation continue."
        icon={Receipt}
        primaryAction={{
          label: 'Facturer une commande',
          icon: ClipboardList,
          permission: 'invoices.create',
          onClick: () => navigate('/commandes'),
        }}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Impayés"
          icon={Wallet}
          value={formatMoney(totalUnpaid, { compact: true })}
          hint={`${formatNumber(unpaid.length)} facture(s)`}
          loading={invoices.isPending}
          onClick={() => setFilter('unpaid')}
        />
        <StatCard
          label="En retard"
          icon={AlarmClock}
          value={formatMoney(totalLate, { compact: true })}
          hint={`${formatNumber(late.length)} facture(s)`}
          loading={invoices.isPending}
          onClick={() => setFilter('late')}
        />
        <StatCard
          label="Relances à faire"
          icon={BellRing}
          value={formatNumber(toRemind)}
          hint={`paliers : ${settings.reminderLevels.join(' / ')} j`}
          loading={invoices.isPending}
          onClick={() => setFilter('late')}
        />
      </div>
      {filter === 'credit' ? (
        <DataTable
          data={credits.data}
          columns={creditColumns}
          loading={credits.isPending}
          error={credits.error}
          onRetry={() => void credits.refetch()}
          onRowClick={(c) => navigate(`/factures/${c.invoice_id}`)}
          exportFileName="avoirs"
          toolbar={
            <Chips value={filter} onChange={setFilter} unpaid={unpaid.length} late={late.length} />
          }
          emptyState={
            <EmptyState
              title="Aucun avoir"
              description="Un avoir se crée depuis la facture à corriger."
            />
          }
        />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          loading={invoices.isPending}
          error={invoices.error}
          onRetry={() => void invoices.refetch()}
          onRowClick={(i) => navigate(`/factures/${i.id}`)}
          exportFileName={
            filter === 'all' ? 'factures' : filter === 'late' ? 'factures-en-retard' : 'impayes'
          }
          searchPlaceholder="N° de facture, client…"
          toolbar={
            <Chips value={filter} onChange={setFilter} unpaid={unpaid.length} late={late.length} />
          }
          emptyState={
            <EmptyState
              icon={Receipt}
              title={filter === 'all' ? 'Aucune facture' : 'Rien à recouvrer'}
              description={
                filter === 'all'
                  ? 'Les factures se créent depuis une commande.'
                  : 'Toutes les factures sont réglées.'
              }
              action={
                filter === 'all' ? (
                  <Button onClick={() => navigate('/commandes')}>Voir les commandes</Button>
                ) : undefined
              }
            />
          }
        />
      )}
    </div>
  );
}

function Chips({
  value,
  onChange,
  unpaid,
  late,
}: {
  value: Filter;
  onChange: (f: Filter) => void;
  unpaid: number;
  late: number;
}) {
  return (
    <FilterChips<Filter>
      value={value}
      onChange={onChange}
      chips={[
        { value: 'all', label: 'Toutes' },
        { value: 'unpaid', label: 'Impayées', count: unpaid },
        { value: 'late', label: 'En retard', count: late },
        { value: 'credit', label: 'Avoirs' },
      ]}
    />
  );
}
