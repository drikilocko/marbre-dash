import { createColumnHelper } from '@tanstack/react-table';
import { ClipboardList, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable, EmptyState, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { useList } from '@/data';
import type { Order } from '@/domain';
import { formatDate, formatMoney } from '@/lib/format';
import { FilterChips } from '../components/FilterChips';
import { OrderStatusBadge } from '../components/StatusBadge';
import { useClientIndex } from '../hooks/useLookups';
import { ORDER_STATUS_LABELS } from '../lib/labels';

type Filter = 'open' | 'all' | Order['status'];
const OPEN: Order['status'][] = ['confirmee', 'en_production', 'prete', 'livree'];
const col = createColumnHelper<Order>();

export default function OrdersPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('open');
  const orders = useList('orders', { orderBy: { field: 'order_date', direction: 'desc' } });
  const clients = useClientIndex();

  const rows = useMemo(() => {
    const all = orders.data ?? [];
    if (filter === 'all') return all;
    if (filter === 'open') return all.filter((o) => OPEN.includes(o.status));
    return all.filter((o) => o.status === filter);
  }, [orders.data, filter]);

  const columns = useMemo(
    () => [
      col.accessor('number', {
        header: 'N°',
        cell: (c) => <span className="num font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((o) => clients.name(o.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'secondary' },
      }),
      col.accessor('order_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('expected_date', {
        header: 'Pose prévue',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('total', {
        header: 'Montant TTC',
        cell: (c) => <span className="num">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <OrderStatusBadge status={c.getValue()} />,
        meta: { mobile: 'hidden', exportValue: (o) => ORDER_STATUS_LABELS[o.status] },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients.map],
  );

  return (
    <div>
      <PageHeader
        title="Commandes"
        description="Les devis acceptés deviennent des commandes : acompte, suivi, facturation."
        icon={ClipboardList}
        primaryAction={{
          label: 'Convertir un devis',
          icon: FileText,
          permission: 'orders.create',
          onClick: () => navigate('/devis'),
        }}
      />
      <DataTable
        data={rows}
        columns={columns}
        loading={orders.isPending}
        error={orders.error}
        onRetry={() => void orders.refetch()}
        onRowClick={(o) => navigate(`/commandes/${o.id}`)}
        exportFileName="commandes"
        searchPlaceholder="N° de commande, client…"
        toolbar={
          <FilterChips<Filter>
            value={filter}
            onChange={setFilter}
            chips={[
              {
                value: 'open',
                label: 'En cours',
                count: (orders.data ?? []).filter((o) => OPEN.includes(o.status)).length,
              },
              { value: 'posee', label: 'Posées' },
              { value: 'annulee', label: 'Annulées' },
              { value: 'all', label: 'Toutes' },
            ]}
          />
        }
        emptyState={
          <EmptyState
            icon={ClipboardList}
            title="Aucune commande ici"
            description="Ouvrez un devis accepté et cliquez « Convertir en commande »."
            action={<Button onClick={() => navigate('/devis')}>Voir les devis</Button>}
          />
        }
      />
    </div>
  );
}
