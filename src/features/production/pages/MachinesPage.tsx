import { CalendarClock, Cog, Gauge, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState, PageHeader, QueryState, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useList } from '@/data/hooks';
import { formatDate, formatNumber, todayIso } from '@/lib/format';
import { maintenanceDue } from '../api/productionLogic';
import { PlanMaintenanceDialog } from '../components/MaintenanceDialogs';
import { MACHINE_TYPE_LABELS, MachineStatusBadge } from '../components/ProductionBits';

export default function MachinesPage() {
  const navigate = useNavigate();
  const machines = useList('machines', { orderBy: { field: 'code' } });
  const ops = useList('operations', { where: { status: ['en_attente', 'en_cours'] } });
  const [open, setOpen] = useState(false);
  const today = todayIso();

  const queue = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of ops.data ?? []) if (o.machine_id) m.set(o.machine_id, (m.get(o.machine_id) ?? 0) + 1);
    return m;
  }, [ops.data]);
  const stats = useMemo(() => {
    const list = machines.data ?? [];
    return {
      ok: list.filter((m) => m.status === 'en_service').length,
      down: list.filter((m) => m.status === 'en_panne' || m.status === 'en_maintenance').length,
      due: list.filter((m) => maintenanceDue(m, today)).length,
    };
  }, [machines.data, today]);

  return (
    <div>
      <PageHeader
        title="Machines"
        description="Parc machines, maintenance préventive et pannes."
        icon={Cog}
        primaryAction={{
          label: 'Planifier une maintenance',
          icon: CalendarClock,
          permission: 'machines.create',
          onClick: () => setOpen(true),
        }}
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="En service" value={formatNumber(stats.ok)} icon={Gauge} loading={machines.isPending} />
        <StatCard label="Arrêtées" value={formatNumber(stats.down)} icon={Wrench} higherIsBetter={false} loading={machines.isPending} />
        <StatCard label="Maintenance due" value={formatNumber(stats.due)} icon={CalendarClock} higherIsBetter={false} loading={machines.isPending} />
      </div>
      <QueryState query={machines} empty={<EmptyState icon={Cog} title="Aucune machine enregistrée" />}>
        {(list) => (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((m) => {
              const due = maintenanceDue(m, today);
              return (
                <Card
                  key={m.id}
                  interactive
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/machines/${m.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/machines/${m.id}`)}
                  className="flex cursor-pointer flex-col gap-3 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display font-semibold">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.code} · {MACHINE_TYPE_LABELS[m.type]} · {[m.brand, m.model].filter(Boolean).join(' ')}
                      </p>
                    </div>
                    <MachineStatusBadge status={m.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-control bg-muted/50 p-2">
                      <p className="num text-sm font-semibold">{formatNumber(m.hours_counter)}</p>
                      <p className="text-[11px] text-muted-foreground">heures</p>
                    </div>
                    <div className="rounded-control bg-muted/50 p-2">
                      <p className="num text-sm font-semibold">{queue.get(m.id) ?? 0}</p>
                      <p className="text-[11px] text-muted-foreground">en file</p>
                    </div>
                    <div className="rounded-control bg-muted/50 p-2">
                      <p className="num text-sm font-semibold">{formatDate(m.next_maintenance_date, 'dayMonth')}</p>
                      <p className="text-[11px] text-muted-foreground">entretien</p>
                    </div>
                  </div>
                  {due && (
                    <Badge tone={due === 'en_retard' ? 'danger' : 'warning'} className="self-start">
                      {due === 'en_retard' ? 'Maintenance en retard' : 'Maintenance cette semaine'}
                    </Badge>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </QueryState>
      <PlanMaintenanceDialog open={open} onOpenChange={setOpen} machines={machines.data ?? []} />
    </div>
  );
}
