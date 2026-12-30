import { createColumnHelper } from '@tanstack/react-table';
import { Coins, Hammer, Plus, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Can, usePermissions } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { NonConformityDialog } from '../components/NonConformityDialog';
import { NC_TYPE_LABELS, useProductionLookups } from '../components/ProductionBits';

type Nc = EntityOf<'non_conformities'>;
const col = createColumnHelper<Nc>();

export default function NonConformitiesPage() {
  const navigate = useNavigate();
  const ncs = useList('non_conformities', { orderBy: { field: 'detected_at', direction: 'desc' } });
  const workOrders = useList('work_orders');
  const lookups = useProductionLookups();
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);

  const woNumber = useMemo(() => {
    const m = new Map((workOrders.data ?? []).map((w) => [w.id, w.number]));
    return (id: string | null) => (id ? (m.get(id) ?? '—') : '—');
  }, [workOrders.data]);

  const stats = useMemo(() => {
    const list = ncs.data ?? [];
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 90);
    const recent = list.filter((n) => n.detected_at >= since.toISOString().slice(0, 10));
    return {
      count: recent.length,
      casse: recent.filter((n) => n.type === 'casse').length,
      cost: recent.reduce((a, n) => a + n.cost, 0),
    };
  }, [ncs.data]);

  const columns = useMemo(
    () => [
      col.accessor('detected_at', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      col.accessor('type', {
        header: 'Type',
        cell: (c) => <Badge tone={c.getValue() === 'casse' ? 'danger' : 'warning'}>{NC_TYPE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'trailing', exportValue: (n) => NC_TYPE_LABELS[n.type] },
      }),
      col.accessor('description', { header: 'Description', meta: { mobile: 'primary' } }),
      col.accessor((n) => woNumber(n.work_order_id), { id: 'wo', header: 'OF', meta: { mobile: 'hidden' } }),
      col.accessor((n) => lookups.employeeName(n.responsible_id), { id: 'resp', header: 'Responsable', meta: { mobile: 'hidden' } }),
      ...(can('costs.view')
        ? [
            col.accessor('cost', {
              header: 'Coût',
              cell: (c) => formatMoney(c.getValue()),
              meta: { align: 'right', mobile: 'hidden' },
            }),
          ]
        : []),
    ],
    [woNumber, lookups, can],
  );

  return (
    <div>
      <PageHeader
        title="Non-conformités & casse"
        description="Chaque incident est tracé avec son coût pour réduire les pertes."
        icon={TriangleAlert}
        primaryAction={{
          label: 'Déclarer',
          icon: Plus,
          permission: 'production.create',
          onClick: () => setOpen(true),
        }}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Incidents (90 j)" value={formatNumber(stats.count)} icon={TriangleAlert} higherIsBetter={false} loading={ncs.isPending} />
        <StatCard label="Casses (90 j)" value={formatNumber(stats.casse)} icon={Hammer} higherIsBetter={false} loading={ncs.isPending} />
        <Can I="costs.view">
          <StatCard label="Coût (90 j)" value={formatMoney(stats.cost, { compact: true })} icon={Coins} higherIsBetter={false} loading={ncs.isPending} />
        </Can>
      </div>
      <DataTable
        data={ncs.data}
        columns={columns}
        loading={ncs.isPending}
        error={ncs.error}
        onRetry={() => void ncs.refetch()}
        onRowClick={(n) => n.work_order_id && navigate(`/atelier/of/${n.work_order_id}`)}
        searchable
        exportFileName="non-conformites"
        emptyState={<EmptyState icon={TriangleAlert} title="Aucune non-conformité" description="Bonne nouvelle : rien à signaler." />}
      />
      <NonConformityDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
