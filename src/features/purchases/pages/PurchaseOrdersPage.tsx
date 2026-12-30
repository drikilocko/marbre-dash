import { createColumnHelper } from '@tanstack/react-table';
import { PackageCheck, Plus, ShoppingBag, Ship } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Can } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import { PO_STATUSES, type EntityOf } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { Chips } from '../components/fields';
import { CUSTOMS_LABELS, PO_STATUS_LABELS, PoStatusBadge, usePurchaseLookups } from '../components/PurchaseBits';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type Filter = PurchaseOrder['status'] | 'a_recevoir' | 'all';
const col = createColumnHelper<PurchaseOrder>();

export default function PurchaseOrdersPage() {
  const navigate = useNavigate();
  const orders = useList('purchase_orders', { orderBy: { field: 'order_date', direction: 'desc' } });
  const lookups = usePurchaseLookups();
  const [filter, setFilter] = useState<Filter>('a_recevoir');
  const today = todayIso();

  const rows = useMemo(
    () =>
      (orders.data ?? []).filter((o) =>
        filter === 'all'
          ? true
          : filter === 'a_recevoir'
            ? o.status === 'envoye' || o.status === 'partiellement_recu'
            : o.status === filter,
      ),
    [orders.data, filter],
  );
  const stats = useMemo(() => {
    const all = orders.data ?? [];
    const pending = all.filter((o) => o.status === 'envoye' || o.status === 'partiellement_recu');
    return {
      pending: pending.length,
      pendingAmount: pending.reduce((a, o) => a + o.total, 0),
      transit: all.filter((o) => o.customs_status === 'en_transit' || o.customs_status === 'au_port').length,
      late: pending.filter((o) => o.expected_date && o.expected_date < today).length,
    };
  }, [orders.data, today]);

  const columns = useMemo(
    () => [
      col.accessor('number', {
        header: 'Numéro',
        cell: (c) => <span className="font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((o) => lookups.supplierName(o.supplier_id), { id: 'supplier', header: 'Fournisseur', meta: { mobile: 'secondary' } }),
      col.accessor('order_date', { header: 'Commandé le', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'hidden' } }),
      col.accessor('expected_date', {
        header: 'Attendu le',
        cell: (c) => {
          const v = c.getValue();
          const o = c.row.original;
          const late = v && v < today && (o.status === 'envoye' || o.status === 'partiellement_recu');
          return <span className={late ? 'text-danger' : ''}>{formatDate(v)}</span>;
        },
        meta: { mobile: 'hidden' },
      }),
      col.accessor('customs_status', {
        header: 'Import',
        cell: (c) =>
          c.getValue() === 'non_applicable' ? (
            <span className="text-muted-foreground">Local</span>
          ) : (
            <Badge tone={c.getValue() === 'dedouane' ? 'success' : 'info'}>{CUSTOMS_LABELS[c.getValue()]}</Badge>
          ),
        meta: { mobile: 'hidden', exportValue: (o) => CUSTOMS_LABELS[o.customs_status] },
      }),
      col.accessor('total', { header: 'Total', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <PoStatusBadge status={c.getValue()} />,
        meta: { mobile: 'trailing', exportValue: (o) => PO_STATUS_LABELS[o.status] },
      }),
    ],
    [lookups, today],
  );

  return (
    <div>
      <PageHeader
        title="Bons de commande"
        description="Commande → réception → facture fournisseur → paiement."
        icon={ShoppingBag}
        primaryAction={{
          label: 'Nouveau bon de commande',
          icon: Plus,
          permission: 'purchases.create',
          onClick: () => navigate('/achats/commandes/nouveau'),
        }}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="À réceptionner" value={formatNumber(stats.pending)} icon={PackageCheck} loading={orders.isPending} onClick={() => setFilter('a_recevoir')} />
        <StatCard label="En retard" value={formatNumber(stats.late)} higherIsBetter={false} loading={orders.isPending} />
        <StatCard label="En transit / au port" value={formatNumber(stats.transit)} icon={Ship} loading={orders.isPending} />
        <Can I="purchases.view">
          <StatCard label="Montant attendu" value={formatMoney(stats.pendingAmount, { compact: true })} loading={orders.isPending} />
        </Can>
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={orders.isPending}
        error={orders.error}
        onRetry={() => void orders.refetch()}
        onRowClick={(o) => navigate(`/achats/commandes/${o.id}`)}
        searchable
        searchPlaceholder="Numéro, container…"
        exportFileName="bons-de-commande"
        toolbar={
          <Chips<Filter>
            ariaLabel="Statut"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'a_recevoir', label: 'À recevoir', count: stats.pending },
              ...PO_STATUSES.map((s) => ({ value: s, label: PO_STATUS_LABELS[s] })),
              { value: 'all', label: 'Tous' },
            ]}
          />
        }
        emptyState={<EmptyState icon={ShoppingBag} title="Aucun bon de commande pour ce filtre" />}
      />
    </div>
  );
}
