import { createColumnHelper } from '@tanstack/react-table';
import { CircleAlert, FileText, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { addDays, invoiceStatus } from '../api/purchaseLogic';
import { Chips } from '../components/fields';
import { PayDialog } from '../components/InvoiceDialogs';
import { INVOICE_STATUS_LABELS, InvoiceStatusBadge, usePurchaseLookups } from '../components/PurchaseBits';

type SupplierInvoice = EntityOf<'supplier_invoices'>;
type Filter = 'ouvertes' | 'en_retard' | 'payee' | 'all';
const col = createColumnHelper<SupplierInvoice>();

export default function SupplierInvoicesPage() {
  const navigate = useNavigate();
  const invoices = useList('supplier_invoices', { orderBy: { field: 'due_date' } });
  const lookups = usePurchaseLookups();
  const { can } = usePermissions();
  const [filter, setFilter] = useState<Filter>('ouvertes');
  const [paying, setPaying] = useState<SupplierInvoice | null>(null);
  const today = todayIso();

  /** Statut recalculé à la date du jour (une facture « à payer » échue passe « en retard »). */
  const rows = useMemo(
    () => (invoices.data ?? []).map((i) => ({ ...i, status: invoiceStatus(i, today) })),
    [invoices.data, today],
  );
  const filtered = rows.filter((i) =>
    filter === 'all' ? true : filter === 'ouvertes' ? i.status !== 'payee' : i.status === filter,
  );
  const stats = useMemo(() => {
    const open = rows.filter((i) => i.status !== 'payee');
    const late = open.filter((i) => i.status === 'en_retard');
    const soon = open.filter((i) => i.due_date >= today && i.due_date <= addDays(today, 15));
    const due = (l: typeof rows) => l.reduce((a, i) => a + i.total - i.amount_paid, 0);
    return { open: due(open), late: due(late), lateCount: late.length, soon: due(soon) };
  }, [rows, today]);

  const columns = useMemo(
    () => [
      col.accessor('number', { header: 'Facture', cell: (c) => <span className="font-medium">{c.getValue()}</span>, meta: { mobile: 'primary' } }),
      col.accessor((i) => lookups.supplierName(i.supplier_id), { id: 'supplier', header: 'Fournisseur', meta: { mobile: 'secondary' } }),
      col.accessor('issue_date', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'hidden' } }),
      col.accessor('due_date', {
        header: 'Échéance',
        cell: (c) => <span className={c.row.original.status === 'en_retard' ? 'text-danger' : ''}>{formatDate(c.getValue())}</span>,
        meta: { mobile: 'hidden' },
      }),
      col.accessor('total', { header: 'Montant', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor((i) => i.total - i.amount_paid, {
        id: 'remaining',
        header: 'Reste à payer',
        cell: (c) => <span className="font-medium">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <InvoiceStatusBadge status={c.getValue()} />,
        meta: { mobile: 'hidden', exportValue: (i) => INVOICE_STATUS_LABELS[i.status] },
      }),
      col.display({
        id: 'pay',
        header: '',
        cell: (c) =>
          can('purchases.update') && c.row.original.status !== 'payee' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                setPaying(c.row.original);
              }}
            >
              Payer
            </Button>
          ) : null,
        meta: { mobile: 'hidden' },
      }),
    ],
    [lookups, can],
  );

  const next = rows.filter((i) => i.status !== 'payee').sort((a, b) => a.due_date.localeCompare(b.due_date))[0];

  return (
    <div>
      <PageHeader
        title="Factures fournisseurs"
        description="Échéancier des dettes fournisseurs et paiements."
        icon={FileText}
        primaryAction={
          next
            ? {
                label: 'Payer la prochaine échéance',
                icon: Wallet,
                permission: 'purchases.update',
                onClick: () => setPaying(next),
              }
            : undefined
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Dettes fournisseurs" value={formatMoney(stats.open, { compact: true })} icon={Wallet} loading={invoices.isPending} />
        <StatCard
          label="En retard"
          value={formatMoney(stats.late, { compact: true })}
          hint={`${formatNumber(stats.lateCount)} facture(s)`}
          icon={CircleAlert}
          loading={invoices.isPending}
          onClick={() => setFilter('en_retard')}
        />
        <StatCard label="À payer sous 15 jours" value={formatMoney(stats.soon, { compact: true })} loading={invoices.isPending} />
      </div>
      <DataTable
        data={filtered}
        columns={columns}
        loading={invoices.isPending}
        error={invoices.error}
        onRetry={() => void invoices.refetch()}
        onRowClick={(i) => i.purchase_order_id && navigate(`/achats/commandes/${i.purchase_order_id}`)}
        searchable
        exportFileName="factures-fournisseurs"
        toolbar={
          <Chips<Filter>
            ariaLabel="Statut"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ouvertes', label: 'À payer' },
              { value: 'en_retard', label: 'En retard', count: stats.lateCount },
              { value: 'payee', label: 'Payées' },
              { value: 'all', label: 'Toutes' },
            ]}
          />
        }
        emptyState={<EmptyState icon={FileText} title="Aucune facture pour ce filtre" />}
      />
      <PayDialog invoice={paying} onOpenChange={(o) => !o && setPaying(null)} />
    </div>
  );
}

