import { createColumnHelper } from '@tanstack/react-table';
import { ArrowLeft, CalendarClock, Cog, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useEntity, useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { InfoRow } from '../components/fields';
import { CompleteMaintenanceDialog, PlanMaintenanceDialog } from '../components/MaintenanceDialogs';
import {
  MACHINE_TYPE_LABELS,
  MachineStatusBadge,
  OPERATION_TYPE_LABELS,
  OpStatusBadge,
} from '../components/ProductionBits';

type Maintenance = EntityOf<'maintenance'>;
const col = createColumnHelper<Maintenance>();
const TYPE_LABELS: Record<Maintenance['type'], string> = {
  preventive: 'Préventive',
  corrective: 'Corrective',
  panne: 'Panne',
};

export default function MachineDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const machine = useEntity('machines', id);
  const history = useList('maintenance', {
    where: { machine_id: id ?? '' },
    orderBy: { field: 'scheduled_date', direction: 'desc' },
  });
  const ops = useList('operations', { where: { machine_id: id ?? '', status: ['en_attente', 'en_cours'] } });
  const workOrders = useList('work_orders', { where: { status: ['planifie', 'en_cours', 'en_pause'] } });
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<'preventive' | 'panne' | null>(null);
  const [closing, setClosing] = useState<Maintenance | null>(null);

  const woById = useMemo(() => new Map((workOrders.data ?? []).map((w) => [w.id, w])), [workOrders.data]);
  const planned = (history.data ?? []).filter((m) => m.status === 'planifiee').sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const done = (history.data ?? []).filter((m) => m.status === 'realisee');
  const yearAgo = useMemo(() => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const lastYear = done.filter((m) => (m.done_date ?? m.scheduled_date) >= yearAgo);

  const columns = useMemo(
    () => [
      col.accessor('scheduled_date', { header: 'Date', cell: (c) => formatDate(c.row.original.done_date ?? c.getValue()), meta: { mobile: 'secondary' } }),
      col.accessor('type', {
        header: 'Type',
        cell: (c) => <Badge tone={c.getValue() === 'panne' ? 'danger' : 'neutral'}>{TYPE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'trailing', exportValue: (m) => TYPE_LABELS[m.type] },
      }),
      col.accessor('description', { header: 'Intervention', meta: { mobile: 'primary' } }),
      col.accessor('downtime_hours', { header: 'Arrêt', cell: (c) => `${formatNumber(c.getValue())} h`, meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('technician', { header: 'Intervenant', cell: (c) => c.getValue() ?? '—', meta: { mobile: 'hidden' } }),
      ...(can('costs.view')
        ? [col.accessor('cost', { header: 'Coût', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } })]
        : []),
    ],
    [can],
  );

  if (machine.isPending) return <LoadingState rows={6} />;
  if (machine.isError) return <ErrorState error={machine.error} onRetry={() => void machine.refetch()} />;
  const m = machine.data;
  if (!m)
    return (
      <EmptyState
        icon={Cog}
        title="Machine introuvable"
        action={
          <Button variant="outline" asChild>
            <Link to="/machines">Retour</Link>
          </Button>
        }
      />
    );
  const openBreakdown = planned.find((x) => x.type === 'panne');
  const down = m.status === 'en_panne' || m.status === 'en_maintenance';

  return (
    <div>
      <PageHeader
        title={m.name}
        description={
          <span className="inline-flex items-center gap-2">
            {m.code} · {MACHINE_TYPE_LABELS[m.type]} <MachineStatusBadge status={m.status} />
          </span>
        }
        icon={Cog}
        primaryAction={
          down && (openBreakdown ?? planned[0])
            ? {
                label: 'Remettre en service',
                icon: Wrench,
                permission: 'machines.update',
                onClick: () => setClosing(openBreakdown ?? planned[0]!),
              }
            : {
                label: 'Signaler une panne',
                icon: Wrench,
                permission: 'machines.create',
                onClick: () => setDialog('panne'),
              }
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/machines')}>
              <ArrowLeft /> Machines
            </Button>
            {can('machines.create') && (
              <Button variant="outline" onClick={() => setDialog('preventive')}>
                <CalendarClock /> Planifier
              </Button>
            )}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Compteur" value={`${formatNumber(m.hours_counter)} h`} />
        <StatCard label="Prochain entretien" value={formatDate(m.next_maintenance_date, 'dayMonth')} />
        <StatCard label="Arrêts (12 mois)" value={`${formatNumber(lastYear.reduce((a, x) => a + x.downtime_hours, 0))} h`} higherIsBetter={false} />
        {can('costs.view') && (
          <StatCard label="Coût entretien (12 mois)" value={formatMoney(lastYear.reduce((a, x) => a + x.cost, 0), { compact: true })} />
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Interventions planifiées</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {planned.length === 0 && <p className="text-sm text-muted-foreground">Aucune intervention planifiée.</p>}
              {planned.map((x) => (
                <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border/70 p-3">
                  <div>
                    <p className="font-medium">{x.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {TYPE_LABELS[x.type]} · {formatDate(x.scheduled_date, 'medium')}
                    </p>
                  </div>
                  {can('machines.update') && (
                    <Button variant="outline" onClick={() => setClosing(x)}>
                      Clôturer
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Historique</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={done}
                columns={columns}
                loading={history.isPending}
                error={history.error}
                pageSize={8}
                exportFileName={`maintenance-${m.code}`}
                emptyState={<EmptyState icon={Wrench} title="Aucune intervention réalisée" />}
              />
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="pt-5">
              <InfoRow label="Marque">{m.brand ?? '—'}</InfoRow>
              <InfoRow label="Modèle">{m.model ?? '—'}</InfoRow>
              <InfoRow label="N° de série">{m.serial_number ?? '—'}</InfoRow>
              <InfoRow label="Mise en service">{formatDate(m.purchase_date)}</InfoRow>
              <InfoRow label="Emplacement">{m.location ?? '—'}</InfoRow>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>File d'attente</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5">
              {(ops.data ?? []).filter((o) => woById.has(o.work_order_id)).length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune opération en attente.</p>
              )}
              {(ops.data ?? [])
                .filter((o) => woById.has(o.work_order_id))
                .slice(0, 10)
                .map((o) => (
                  <Link
                    key={o.id}
                    to={`/atelier/of/${o.work_order_id}`}
                    className="flex min-h-11 items-center gap-2 rounded-control border border-border/60 px-2.5 text-sm hover:border-primary/40"
                  >
                    <span className="num font-medium">{woById.get(o.work_order_id)?.number}</span>
                    <span className="truncate text-xs text-muted-foreground">{OPERATION_TYPE_LABELS[o.type]}</span>
                    <span className="ml-auto">
                      <OpStatusBadge op={o} />
                    </span>
                  </Link>
                ))}
            </CardContent>
          </Card>
        </div>
      </div>
      <PlanMaintenanceDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        machines={[m]}
        machine={m}
        mode={dialog ?? 'preventive'}
      />
      <CompleteMaintenanceDialog item={closing} onOpenChange={(o) => !o && setClosing(null)} />
    </div>
  );
}
