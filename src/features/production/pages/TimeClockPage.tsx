import { CircleCheck, Pause, Play, Search, Timer, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import { EmptyState, LoadingState, notify, PageHeader } from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useList } from '@/data/hooks';
import { normalizeText } from '@/data/shared';
import type { EntityOf } from '@/domain';
import { cn } from '@/lib/cn';
import { runningMinutes, timerState } from '../api/productionLogic';
import { useProductionActions } from '../api/useProductionActions';
import {
  formatMinutes,
  OPERATION_TYPE_LABELS,
  OpStatusBadge,
  PRIORITY_RANK,
  PriorityBadge,
  useProductionLookups,
} from '../components/ProductionBits';

type Operation = EntityOf<'operations'>;
type WorkOrder = EntityOf<'work_orders'>;
const LAST_OPERATOR = 'artech.atelier.operator';

/** Chrono qui se rafraîchit toutes les 15 s. */
function useNow(intervalMs = 15_000): string {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * Pointage atelier, pensé pour une tablette au mur : l'opérateur se choisit, puis
 * Démarrer / Pause / Terminer en gros boutons. Chaque pause ou fin crée un temps pointé.
 */
export default function TimeClockPage() {
  const [params] = useSearchParams();
  const ofFilter = params.get('of');
  const lookups = useProductionLookups();
  const orders = useList('work_orders', { where: { status: ['planifie', 'en_cours', 'en_pause'] } });
  const ops = useList('operations', { where: { status: ['en_attente', 'en_cours', 'bloque'] } });
  const { run } = useProductionActions();
  const canPoint = usePermission('production.update');
  const now = useNow();
  const [operatorId, setOperatorId] = useState<string | null>(() => localStorage.getItem(LAST_OPERATOR));
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const woById = useMemo(() => new Map((orders.data ?? []).map((w) => [w.id, w])), [orders.data]);
  const operator = operatorId ? lookups.employeeById.get(operatorId) : undefined;

  const activeOps = useMemo(
    () =>
      (ops.data ?? []).filter(
        (o) => woById.has(o.work_order_id) && (!ofFilter || o.work_order_id === ofFilter),
      ),
    [ops.data, woById, ofFilter],
  );

  /** Prochaine opération à faire de chaque OF (on respecte l'ordre de la gamme). */
  const nextOfEachWo = useMemo(() => {
    const first = new Map<string, Operation>();
    for (const o of [...activeOps].sort((a, b) => a.sequence - b.sequence))
      if (!first.has(o.work_order_id)) first.set(o.work_order_id, o);
    return new Set([...first.values()].map((o) => o.id));
  }, [activeOps]);

  const sortOps = (list: Operation[]) =>
    [...list].sort((a, b) => {
      const wa = woById.get(a.work_order_id)!;
      const wb = woById.get(b.work_order_id)!;
      return (
        PRIORITY_RANK[wa.priority] - PRIORITY_RANK[wb.priority] ||
        (wa.planned_end ?? '9').localeCompare(wb.planned_end ?? '9') ||
        a.sequence - b.sequence
      );
    });

  const running = activeOps.filter((o) => o.status === 'en_cours' && o.operator_id === operatorId);
  const mine = sortOps(activeOps.filter((o) => o.status !== 'en_cours' && o.operator_id === operatorId));
  const open = sortOps(
    activeOps.filter((o) => !o.operator_id && o.status === 'en_attente' && nextOfEachWo.has(o.id)),
  ).slice(0, 12);

  const operatorsWithWork = useMemo(() => {
    const set = new Set((ops.data ?? []).map((o) => o.operator_id).filter(Boolean));
    const needle = normalizeText(search.trim());
    return [...lookups.employees]
      .filter((e) => !needle || normalizeText(`${e.first_name} ${e.last_name} ${e.matricule}`).includes(needle))
      .sort((a, b) => Number(set.has(b.id)) - Number(set.has(a.id)) || a.last_name.localeCompare(b.last_name));
  }, [lookups.employees, ops.data, search]);

  const choose = (id: string | null) => {
    setOperatorId(id);
    if (id) localStorage.setItem(LAST_OPERATOR, id);
    else localStorage.removeItem(LAST_OPERATOR);
  };

  const action = async (op: Operation, kind: 'start' | 'pause' | 'finish') => {
    if (!operatorId) return;
    setBusy(op.id);
    try {
      if (kind === 'start') await run((a) => a.start(op, operatorId));
      else if (kind === 'pause') await run((a) => a.pause(op));
      else await run((a) => a.finish(op));
      notify.success(
        kind === 'start' ? 'C’est parti !' : kind === 'pause' ? 'En pause — temps enregistré' : 'Opération terminée',
        OPERATION_TYPE_LABELS[op.type],
      );
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  };

  /* ----------------------------- Choix de l'opérateur ----------------------------- */
  if (!operator) {
    return (
      <div>
        <PageHeader title="Pointage atelier" description="Touchez votre nom pour commencer." icon={Timer} />
        <Input
          icon={Search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Nom ou matricule"
          aria-label="Rechercher un opérateur"
          className="mb-4 h-14 text-lg md:max-w-md"
        />
        {lookups.employeesError ? (
          <EmptyState icon={UserRound} title="Liste du personnel inaccessible" description="Votre rôle ne permet pas de voir les employés." />
        ) : lookups.employees.length === 0 ? (
          <LoadingState rows={4} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {operatorsWithWork.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => choose(e.id)}
                className="glass card-hover flex min-h-28 flex-col items-center justify-center gap-2 rounded-card p-3 text-center"
              >
                <Avatar name={`${e.first_name} ${e.last_name}`} src={e.photo_url ?? undefined} className="h-14 w-14 text-lg" />
                <span className="font-medium leading-tight">
                  {e.first_name} {e.last_name}
                </span>
                <span className="text-xs text-muted-foreground">{e.matricule}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* -------------------------------- Écran de pointage -------------------------------- */
  const renderOp = (o: Operation, variant: 'running' | 'queue') => {
    const wo = woById.get(o.work_order_id) as WorkOrder;
    const state = timerState(o);
    const minutes = runningMinutes(o, now);
    return (
      <Card
        key={o.id}
        className={cn('flex flex-col gap-4 p-4 md:p-5', variant === 'running' && 'border-primary/50 shadow-glow')}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-display text-xl font-semibold md:text-2xl">{OPERATION_TYPE_LABELS[o.type]}</p>
            <p className="text-sm text-muted-foreground">
              {wo.number} · {lookups.projectLabel(wo.project_id)}
            </p>
            <p className="text-sm text-muted-foreground">Machine : {lookups.machineName(o.machine_id)}</p>
          </div>
          <div className="flex items-center gap-2">
            <PriorityBadge priority={wo.priority} />
            <OpStatusBadge op={o} />
          </div>
        </div>
        <div className="flex items-baseline gap-3">
          <span className={cn('num font-display text-4xl font-semibold', state === 'en_cours' ? 'text-primary-ink' : 'text-muted-foreground')}>
            {formatMinutes(minutes)}
          </span>
          <span className="num text-sm text-muted-foreground">/ prévu {formatMinutes(o.planned_minutes)}</span>
        </div>
        {canPoint && (
          <div className="grid grid-cols-2 gap-3">
            {state === 'en_cours' ? (
              <>
                <Button size="xl" variant="secondary" className="h-16 text-lg" loading={busy === o.id} onClick={() => void action(o, 'pause')}>
                  <Pause /> Pause
                </Button>
                <Button size="xl" variant="success" className="h-16 text-lg" loading={busy === o.id} onClick={() => void action(o, 'finish')}>
                  <CircleCheck /> Terminer
                </Button>
              </>
            ) : (
              <Button size="xl" className="col-span-2 h-16 text-lg" loading={busy === o.id} onClick={() => void action(o, 'start')}>
                <Play /> {state === 'en_pause' ? 'Reprendre' : 'Démarrer'}
              </Button>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={`${operator.first_name} ${operator.last_name}`} src={operator.photo_url ?? undefined} className="h-12 w-12" />
          <div>
            <h1 className="font-display text-2xl font-semibold">
              {operator.first_name} {operator.last_name}
            </h1>
            <p className="text-sm text-muted-foreground">Pointage atelier</p>
          </div>
        </div>
        <Button variant="outline" size="lg" onClick={() => choose(null)}>
          Changer
        </Button>
      </div>
      {ops.isPending || orders.isPending ? (
        <LoadingState rows={4} />
      ) : (
        <div className="flex flex-col gap-6">
          {running.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-primary-ink">En cours</h2>
              {running.map((o) => renderOp(o, 'running'))}
            </section>
          )}
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Mes opérations</h2>
            {mine.length === 0 ? (
              <p className="text-sm text-muted-foreground">Rien ne vous est affecté pour l'instant.</p>
            ) : (
              mine.slice(0, 6).map((o) => renderOp(o, 'queue'))
            )}
          </section>
          {open.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">À prendre</h2>
              <div className="grid gap-3 md:grid-cols-2">{open.map((o) => renderOp(o, 'queue'))}</div>
            </section>
          )}
          {running.length === 0 && mine.length === 0 && open.length === 0 && (
            <EmptyState icon={Timer} title="Aucune opération en attente" description="L'atelier est à jour." />
          )}
        </div>
      )}
    </div>
  );
}
