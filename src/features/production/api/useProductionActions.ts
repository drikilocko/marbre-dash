import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { queryKeys, useDataSource, type DataSource } from '@/data';
import type { EntityName, EntityOf, InputOf } from '@/domain';
import { mmToM2, todayIso } from '@/lib/format';
import {
  buildOperations,
  deriveWorkOrderStatus,
  elapsedMinutes,
  nextWorkOrderNumber,
  type NestingResult,
  type OperationType,
} from './productionLogic';

type Operation = EntityOf<'operations'>;
type WorkOrder = EntityOf<'work_orders'>;
type Machine = EntityOf<'machines'>;
type Maintenance = EntityOf<'maintenance'>;

const nowIso = () => new Date().toISOString();

function addDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createProductionActions(ds: DataSource) {
  /** Recalcule le statut de l'OF à partir de ses opérations. */
  const syncWorkOrder = async (workOrderId: string) => {
    const wo = await ds.repo('work_orders').getOrThrow(workOrderId);
    const ops = await ds.repo('operations').list({ where: { work_order_id: workOrderId } });
    const status = deriveWorkOrderStatus(wo.status, ops);
    if (status !== wo.status)
      await ds.repo('work_orders').update(wo.id, {
        status,
        actual_end: status === 'termine' ? todayIso() : null,
      });
  };

  /** Enregistre le temps de la session en cours d'une opération. */
  const closeSession = async (op: Operation, end: string) => {
    if (op.status !== 'en_cours' || !op.started_at) return 0;
    const minutes = elapsedMinutes(op.started_at, end);
    if (op.operator_id) {
      const wo = await ds.repo('work_orders').get(op.work_order_id);
      await ds.repo('time_entries').create({
        employee_id: op.operator_id,
        project_id: wo?.project_id ?? null,
        operation_id: op.id,
        work_date: todayIso(new Date(end)),
        minutes,
        activity: op.type,
      });
    }
    return minutes;
  };

  return {
    async createWorkOrder(input: {
      order_id?: string | null;
      project_id?: string | null;
      priority: WorkOrder['priority'];
      planned_start: string | null;
      planned_end: string | null;
      notes?: string | null;
      types: OperationType[];
      areaM2?: number;
    }) {
      if (!input.types.length) throw new Error('Choisissez au moins une opération.');
      const existing = await ds.repo('work_orders').list({ includeDeleted: true });
      const machines = await ds.repo('machines').list();
      const wo = await ds.repo('work_orders').create({
        number: nextWorkOrderNumber(
          existing.map((w) => w.number),
          input.planned_start ?? todayIso(),
        ),
        order_id: input.order_id ?? null,
        project_id: input.project_id ?? null,
        status: 'planifie',
        priority: input.priority,
        planned_start: input.planned_start,
        planned_end: input.planned_end,
        notes: input.notes ?? null,
      });
      await ds
        .repo('operations')
        .createMany(buildOperations(wo.id, machines, { types: input.types, areaM2: input.areaM2 }));
      return wo;
    },

    async setWorkOrderStatus(wo: WorkOrder, status: WorkOrder['status']) {
      if (status === 'termine') {
        const ops = await ds.repo('operations').list({ where: { work_order_id: wo.id } });
        const end = nowIso();
        for (const op of ops.filter((o) => o.status !== 'termine')) {
          const extra = await closeSession(op, end);
          await ds.repo('operations').update(op.id, {
            status: 'termine',
            finished_at: end,
            started_at: op.status === 'en_cours' ? op.started_at : null,
            actual_minutes: (op.actual_minutes ?? 0) + extra || op.actual_minutes,
          });
        }
      }
      return ds.repo('work_orders').update(wo.id, {
        status,
        actual_end: status === 'termine' ? todayIso() : null,
      });
    },

    async updateOperation(op: Operation, patch: Partial<InputOf<'operations'>>) {
      return ds.repo('operations').update(op.id, patch);
    },

    async addOperation(wo: WorkOrder, type: OperationType) {
      const ops = await ds.repo('operations').list({ where: { work_order_id: wo.id } });
      const machines = await ds.repo('machines').list();
      const [input] = buildOperations(wo.id, machines, { types: [type] });
      return ds.repo('operations').create({
        ...input!,
        sequence: ops.reduce((m, o) => Math.max(m, o.sequence), -1) + 1,
      });
    },

    /* ------------------------------- Pointage ------------------------------- */

    async start(op: Operation, operatorId: string) {
      if (op.status === 'termine') throw new Error('Cette opération est déjà terminée.');
      const updated = await ds.repo('operations').update(op.id, {
        status: 'en_cours',
        operator_id: operatorId,
        started_at: nowIso(),
      });
      await syncWorkOrder(op.work_order_id);
      return updated;
    },

    async pause(op: Operation) {
      const end = nowIso();
      const minutes = await closeSession(op, end);
      const updated = await ds.repo('operations').update(op.id, {
        status: 'en_attente',
        started_at: null,
        actual_minutes: (op.actual_minutes ?? 0) + minutes,
      });
      await syncWorkOrder(op.work_order_id);
      return updated;
    },

    async finish(op: Operation) {
      const end = nowIso();
      const minutes = await closeSession(op, end);
      const updated = await ds.repo('operations').update(op.id, {
        status: 'termine',
        finished_at: end,
        actual_minutes: (op.actual_minutes ?? 0) + minutes || null,
      });
      await syncWorkOrder(op.work_order_id);
      return updated;
    },

    async block(op: Operation, reason: string) {
      const end = nowIso();
      const minutes = await closeSession(op, end);
      const updated = await ds.repo('operations').update(op.id, {
        status: 'bloque',
        started_at: null,
        actual_minutes: (op.actual_minutes ?? 0) + minutes || op.actual_minutes,
        notes: reason,
      });
      await syncWorkOrder(op.work_order_id);
      return updated;
    },

    /* ------------------------------- Calepinage ------------------------------- */

    /**
     * Valide un plan de découpe : les tranches utilisées passent « en découpe » (réservées
     * au projet), les chutes réutilisables sont créées avec leur code et un mouvement d'entrée.
     */
    async applyNesting(result: NestingResult, opts: { projectId?: string | null; locationId?: string | null }) {
      const slabIds = result.layouts.map((l) => l.slab.id);
      const slabs = await ds.repo('slabs').list({ where: { id: slabIds } });
      const byId = new Map(slabs.map((s) => [s.id, s]));
      const existing = await ds.repo('offcuts').list({ includeDeleted: true });
      let seq = existing.reduce((m, o) => Math.max(m, Number(/^CH-(\d+)$/.exec(o.code)?.[1] ?? 0)), 0);
      const created: EntityOf<'offcuts'>[] = [];
      const moved_at = nowIso();
      for (const layout of result.layouts) {
        const slab = byId.get(layout.slab.id);
        if (!slab) continue;
        await ds.repo('slabs').update(slab.id, {
          status: 'en_decoupe',
          reserved_project_id: opts.projectId ?? slab.reserved_project_id,
        });
        for (const o of layout.offcuts) {
          seq += 1;
          const offcut = await ds.repo('offcuts').create({
            code: `CH-${String(seq).padStart(4, '0')}`,
            material_id: slab.material_id,
            slab_id: slab.id,
            length_mm: Math.max(o.w, o.h),
            width_mm: Math.min(o.w, o.h),
            thickness_mm: slab.thickness_mm,
            area_m2: mmToM2(o.w, o.h),
            location_id: opts.locationId ?? null,
            status: 'disponible',
            notes: `Calepinage ${slab.code}`,
          });
          created.push(offcut);
          await ds.repo('stock_movements').create({
            type: 'entree',
            item_type: 'offcut',
            item_id: offcut.id,
            material_id: slab.material_id,
            quantity: offcut.area_m2,
            unit: 'm2',
            to_location_id: offcut.location_id,
            project_id: opts.projectId ?? null,
            reference: slab.code,
            moved_at,
            notes: 'Chute issue du calepinage',
          });
        }
      }
      return { slabs: slabIds.length, offcuts: created };
    },

    /* ------------------------------ Non-conformités ------------------------------ */

    async declareNonConformity(input: InputOf<'non_conformities'>) {
      const nc = await ds.repo('non_conformities').create(input);
      if (input.type === 'casse' && input.slab_id) {
        const slab = await ds.repo('slabs').get(input.slab_id);
        if (slab && slab.status !== 'vendue' && slab.status !== 'rebut') {
          await ds.repo('slabs').update(slab.id, { status: 'rebut', location_id: null });
          await ds.repo('stock_movements').create({
            type: 'sortie',
            item_type: 'slab',
            item_id: slab.id,
            material_id: slab.material_id,
            quantity: slab.area_m2,
            unit: 'm2',
            unit_cost: slab.area_m2 ? Math.round(slab.unit_cost / slab.area_m2) : 0,
            from_location_id: slab.location_id,
            reference: slab.code,
            moved_at: nowIso(),
            notes: `Casse : ${input.description}`,
          });
        }
      }
      return nc;
    },

    /* -------------------------------- Machines -------------------------------- */

    async planMaintenance(machine: Machine, input: { scheduled_date: string; description: string; type?: Maintenance['type'] }) {
      const m = await ds.repo('maintenance').create({
        machine_id: machine.id,
        type: input.type ?? 'preventive',
        scheduled_date: input.scheduled_date,
        description: input.description,
        status: 'planifiee',
      });
      if (!machine.next_maintenance_date || input.scheduled_date < machine.next_maintenance_date)
        await ds.repo('machines').update(machine.id, { next_maintenance_date: input.scheduled_date });
      return m;
    },

    async reportBreakdown(machine: Machine, description: string) {
      const m = await ds.repo('maintenance').create({
        machine_id: machine.id,
        type: 'panne',
        scheduled_date: todayIso(),
        description,
        status: 'planifiee',
      });
      await ds.repo('machines').update(machine.id, { status: 'en_panne' });
      return m;
    },

    /** Clôture une intervention ; une préventive replanifie la suivante (`intervalDays`). */
    async completeMaintenance(
      m: Maintenance,
      input: { cost: number; downtime_hours: number; technician?: string | null; intervalDays?: number },
    ) {
      const done = todayIso();
      const updated = await ds.repo('maintenance').update(m.id, {
        status: 'realisee',
        done_date: done,
        cost: Math.round(input.cost),
        downtime_hours: input.downtime_hours,
        technician: input.technician ?? m.technician,
      });
      const machine = await ds.repo('machines').getOrThrow(m.machine_id);
      const pending = await ds
        .repo('maintenance')
        .list({ where: { machine_id: machine.id, status: 'planifiee' }, orderBy: { field: 'scheduled_date' } });
      let next = pending[0]?.scheduled_date ?? null;
      if (m.type === 'preventive' && !next) {
        next = addDays(done, input.intervalDays ?? 90);
        await ds.repo('maintenance').create({
          machine_id: machine.id,
          type: 'preventive',
          scheduled_date: next,
          description: m.description,
          status: 'planifiee',
        });
      }
      await ds.repo('machines').update(machine.id, {
        status: 'en_service',
        next_maintenance_date: next,
        hours_counter: machine.hours_counter,
      });
      return updated;
    },
  };
}

export type ProductionActions = ReturnType<typeof createProductionActions>;

const TOUCHED: EntityName[] = [
  'work_orders',
  'operations',
  'time_entries',
  'machines',
  'maintenance',
  'non_conformities',
  'slabs',
  'offcuts',
  'stock_movements',
];

export function useProductionActions() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const actions = useMemo(() => createProductionActions(ds), [ds]);
  const run = useCallback(
    async <T>(fn: (a: ProductionActions) => Promise<T>): Promise<T> => {
      try {
        return await fn(actions);
      } finally {
        await Promise.all(TOUCHED.map((e) => qc.invalidateQueries({ queryKey: queryKeys.all(e) })));
      }
    },
    [actions, qc],
  );
  return { actions, run };
}
