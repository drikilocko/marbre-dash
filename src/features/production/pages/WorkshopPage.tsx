import { ChevronRight, Clock, Factory, Grid3x3, LayoutGrid, Plus, Timer, TriangleAlert } from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import { EmptyState, LoadingState, notify, PageHeader, useConfirm, ErrorState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, todayIso } from '@/lib/format';
import { workOrderProgress } from '../api/productionLogic';
import { useProductionActions } from '../api/useProductionActions';
import {
  formatMinutes,
  MachineStatusBadge,
  OPERATION_TYPE_LABELS,
  OpStatusBadge,
  PRIORITY_RANK,
  PriorityBadge,
  useProductionLookups,
  WO_STATUS_LABELS,
} from '../components/ProductionBits';

type WorkOrder = EntityOf<'work_orders'>;
type Operation = EntityOf<'operations'>;
type Column = Exclude<WorkOrder['status'], 'annule'>;

const COLUMNS: Column[] = ['planifie', 'en_cours', 'en_pause', 'termine'];
const NEXT: Partial<Record<Column, Column>> = { planifie: 'en_cours', en_cours: 'termine', en_pause: 'en_cours' };
const COLUMN_ACCENT: Record<Column, string> = {
  planifie: 'bg-muted-foreground',
  en_cours: 'bg-info',
  en_pause: 'bg-warning',
  termine: 'bg-success',
};

export default function WorkshopPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('vue') ?? 'kanban';
  const recent = useMemo(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 21);
    return d.toISOString().slice(0, 10);
  }, []);
  const orders = useList('work_orders', { where: { status: ['planifie', 'en_cours', 'en_pause', 'termine'] } });
  const ops = useList('operations', { orderBy: { field: 'sequence' } });
  const lookups = useProductionLookups();
  const { run } = useProductionActions();
  const confirm = useConfirm();
  const canUpdate = usePermission('production.update');
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Column | null>(null);
  const today = todayIso();

  const opsByWo = useMemo(() => {
    const m = new Map<string, Operation[]>();
    for (const o of ops.data ?? []) {
      const arr = m.get(o.work_order_id) ?? [];
      arr.push(o);
      m.set(o.work_order_id, arr);
    }
    return m;
  }, [ops.data]);

  const columns = useMemo(() => {
    const by: Record<Column, WorkOrder[]> = { planifie: [], en_cours: [], en_pause: [], termine: [] };
    for (const wo of orders.data ?? []) {
      if (wo.status === 'annule') continue;
      if (wo.status === 'termine' && (wo.actual_end ?? wo.updated_at.slice(0, 10)) < recent) continue;
      by[wo.status].push(wo);
    }
    for (const c of COLUMNS)
      by[c].sort(
        (a, b) =>
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          (a.planned_end ?? '9').localeCompare(b.planned_end ?? '9'),
      );
    return by;
  }, [orders.data, recent]);

  const move = async (wo: WorkOrder, to: Column) => {
    if (wo.status === to) return;
    if (
      to === 'termine' &&
      !(await confirm({
        title: `Terminer ${wo.number} ?`,
        description: 'Toutes les opérations restantes seront marquées terminées.',
      }))
    )
      return;
    try {
      await run((a) => a.setWorkOrderStatus(wo, to));
      notify.success(`${wo.number} → ${WO_STATUS_LABELS[to]}`);
    } catch (e) {
      notify.error(e);
    }
  };

  const onDrop = (e: DragEvent, to: Column) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain') || dragId;
    const wo = (orders.data ?? []).find((w) => w.id === id);
    setDragId(null);
    if (wo) void move(wo, to);
  };

  const machineQueues = useMemo(() => {
    const active = new Set(
      (orders.data ?? []).filter((w) => w.status !== 'termine' && w.status !== 'annule').map((w) => w.id),
    );
    const woById = new Map((orders.data ?? []).map((w) => [w.id, w]));
    return lookups.machines.map((m) => {
      const queue = (ops.data ?? [])
        .filter((o) => o.machine_id === m.id && o.status !== 'termine' && active.has(o.work_order_id))
        .sort((a, b) => {
          if (a.status === 'en_cours' && b.status !== 'en_cours') return -1;
          if (b.status === 'en_cours' && a.status !== 'en_cours') return 1;
          const wa = woById.get(a.work_order_id)!;
          const wb = woById.get(b.work_order_id)!;
          return (
            PRIORITY_RANK[wa.priority] - PRIORITY_RANK[wb.priority] ||
            (wa.planned_end ?? '9').localeCompare(wb.planned_end ?? '9')
          );
        });
      return { machine: m, queue, woById, load: queue.reduce((a, o) => a + o.planned_minutes, 0) };
    });
  }, [lookups.machines, ops.data, orders.data]);

  const loading = orders.isPending || ops.isPending;

  return (
    <div>
      <PageHeader
        title="Atelier"
        description="Ordres de fabrication : glissez une carte pour changer son état."
        icon={Factory}
        primaryAction={{
          label: 'Nouvel OF',
          icon: Plus,
          permission: 'production.create',
          onClick: () => navigate('/atelier/of/nouveau'),
        }}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/atelier/pointage">
                <Timer /> Pointage
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/atelier/calepinage">
                <Grid3x3 /> Calepinage
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/atelier/non-conformites">
                <TriangleAlert /> Non-conformités
              </Link>
            </Button>
          </>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          setParams(
            (p) => {
              p.set('vue', v);
              return p;
            },
            { replace: true },
          )
        }
      >
        <TabsList>
          <TabsTrigger value="kanban">
            <LayoutGrid className="h-4 w-4" /> Kanban
          </TabsTrigger>
          <TabsTrigger value="machines">
            <Factory className="h-4 w-4" /> File par machine
          </TabsTrigger>
        </TabsList>

        <TabsContent value="kanban">
          {loading ? (
            <LoadingState rows={6} />
          ) : orders.isError ? (
            <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
          ) : (orders.data ?? []).length === 0 ? (
            <EmptyState
              icon={Factory}
              title="Aucun ordre de fabrication"
              description="Créez un OF depuis une commande client."
              action={<Button onClick={() => navigate('/atelier/of/nouveau')}>Nouvel OF</Button>}
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {COLUMNS.map((c) => (
                <section
                  key={c}
                  aria-label={WO_STATUS_LABELS[c]}
                  onDragOver={(e) => {
                    if (!canUpdate) return;
                    e.preventDefault();
                    setOver(c);
                  }}
                  onDragLeave={() => setOver((o) => (o === c ? null : o))}
                  onDrop={(e) => canUpdate && onDrop(e, c)}
                  className={cn(
                    'flex min-h-40 flex-col gap-2 rounded-card border border-border/70 bg-muted/30 p-2 transition-colors',
                    over === c && 'border-primary bg-primary/5',
                  )}
                >
                  <header className="flex items-center justify-between px-2 py-1">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className={cn('h-2 w-2 rounded-full', COLUMN_ACCENT[c])} />
                      {WO_STATUS_LABELS[c]}
                    </span>
                    <span className="num rounded-full bg-muted px-2 text-xs">{columns[c].length}</span>
                  </header>
                  {columns[c].length === 0 && (
                    <p className="px-2 py-6 text-center text-xs text-muted-foreground">Aucun OF</p>
                  )}
                  {columns[c].map((wo) => {
                    const p = workOrderProgress(opsByWo.get(wo.id) ?? []);
                    const late = wo.status !== 'termine' && wo.planned_end && wo.planned_end < today;
                    const next = NEXT[c];
                    return (
                      <Card
                        key={wo.id}
                        draggable={canUpdate}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', wo.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDragId(wo.id);
                        }}
                        onDragEnd={() => setDragId(null)}
                        className={cn(
                          'flex cursor-grab flex-col gap-2 p-3 active:cursor-grabbing',
                          dragId === wo.id && 'opacity-50',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/atelier/of/${wo.id}`} className="num font-display font-semibold hover:text-primary-ink">
                            {wo.number}
                          </Link>
                          <PriorityBadge priority={wo.priority} />
                        </div>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{lookups.projectLabel(wo.project_id)}</p>
                        <Progress value={p.percent} tone={c === 'termine' ? 'success' : 'gold'} />
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">
                            {p.current ? OPERATION_TYPE_LABELS[p.current.type] : 'Toutes les étapes faites'}
                          </span>
                          <span className={cn('num inline-flex shrink-0 items-center gap-1', late ? 'text-danger' : 'text-muted-foreground')}>
                            <Clock className="h-3 w-3" /> {formatDate(wo.planned_end, 'dayMonth')}
                          </span>
                        </div>
                        {canUpdate && next && (
                          <Button size="sm" variant="ghost" className="self-end" onClick={() => void move(wo, next)}>
                            {WO_STATUS_LABELS[next]} <ChevronRight />
                          </Button>
                        )}
                      </Card>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="machines">
          {loading ? (
            <LoadingState rows={6} />
          ) : machineQueues.length === 0 ? (
            <EmptyState icon={Factory} title="Aucune machine" action={<Button asChild><Link to="/machines">Machines</Link></Button>} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {machineQueues.map(({ machine, queue, woById, load }) => (
                <Card key={machine.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link to={`/machines/${machine.id}`} className="font-display font-semibold hover:text-primary-ink">
                        {machine.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {machine.code} · charge {formatMinutes(load)}
                      </p>
                    </div>
                    <MachineStatusBadge status={machine.status} />
                  </div>
                  {queue.length === 0 ? (
                    <p className="text-xs text-muted-foreground">File vide</p>
                  ) : (
                    <ol className="flex flex-col gap-1.5">
                      {queue.slice(0, 8).map((o, i) => {
                        const wo = woById.get(o.work_order_id)!;
                        return (
                          <li key={o.id}>
                            <Link
                              to={`/atelier/of/${wo.id}`}
                              className="flex min-h-11 items-center gap-2 rounded-control border border-border/60 px-2.5 text-sm hover:border-primary/40"
                            >
                              <span className="num w-5 text-xs text-muted-foreground">{i + 1}</span>
                              <span className="num font-medium">{wo.number}</span>
                              <span className="truncate text-xs text-muted-foreground">{OPERATION_TYPE_LABELS[o.type]}</span>
                              <span className="ml-auto flex items-center gap-1.5">
                                <PriorityBadge priority={wo.priority} />
                                <OpStatusBadge op={o} />
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                      {queue.length > 8 && (
                        <li className="text-xs text-muted-foreground">+ {queue.length - 8} opération(s)</li>
                      )}
                    </ol>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
