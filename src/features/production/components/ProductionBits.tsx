import { useMemo } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import { MACHINE_TYPE_LABELS, OPERATION_TYPE_LABELS, type EntityOf, type Priority } from '@/domain';

type WorkOrder = EntityOf<'work_orders'>;
type Operation = EntityOf<'operations'>;
type Machine = EntityOf<'machines'>;

export const WO_STATUS_LABELS: Record<WorkOrder['status'], string> = {
  planifie: 'Planifié',
  en_cours: 'En cours',
  en_pause: 'En pause',
  termine: 'Terminé',
  annule: 'Annulé',
};
const WO_TONES: Record<WorkOrder['status'], BadgeTone> = {
  planifie: 'neutral',
  en_cours: 'info',
  en_pause: 'warning',
  termine: 'success',
  annule: 'danger',
};
export function WoStatusBadge({ status }: { status: WorkOrder['status'] }) {
  return <Badge tone={WO_TONES[status]}>{WO_STATUS_LABELS[status]}</Badge>;
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  basse: 'Basse',
  normale: 'Normale',
  haute: 'Haute',
  urgente: 'Urgente',
};
const PRIORITY_TONES: Record<Priority, BadgeTone> = {
  basse: 'neutral',
  normale: 'neutral',
  haute: 'warning',
  urgente: 'danger',
};
export const PRIORITY_RANK: Record<Priority, number> = { urgente: 0, haute: 1, normale: 2, basse: 3 };
export function PriorityBadge({ priority }: { priority: Priority }) {
  if (priority === 'normale' || priority === 'basse') return null;
  return <Badge tone={PRIORITY_TONES[priority]}>{PRIORITY_LABELS[priority]}</Badge>;
}

export const OP_STATUS_LABELS: Record<Operation['status'], string> = {
  en_attente: 'En attente',
  en_cours: 'En cours',
  termine: 'Terminé',
  bloque: 'Bloqué',
};
const OP_TONES: Record<Operation['status'], BadgeTone> = {
  en_attente: 'neutral',
  en_cours: 'info',
  termine: 'success',
  bloque: 'danger',
};
export function OpStatusBadge({ op }: { op: Pick<Operation, 'status' | 'actual_minutes'> }) {
  if (op.status === 'en_attente' && (op.actual_minutes ?? 0) > 0)
    return <Badge tone="warning">En pause</Badge>;
  return <Badge tone={OP_TONES[op.status]}>{OP_STATUS_LABELS[op.status]}</Badge>;
}

export const MACHINE_STATUS_LABELS: Record<Machine['status'], string> = {
  en_service: 'En service',
  en_maintenance: 'En maintenance',
  en_panne: 'En panne',
  hors_service: 'Hors service',
};
const MACHINE_TONES: Record<Machine['status'], BadgeTone> = {
  en_service: 'success',
  en_maintenance: 'warning',
  en_panne: 'danger',
  hors_service: 'neutral',
};
export function MachineStatusBadge({ status }: { status: Machine['status'] }) {
  return <Badge tone={MACHINE_TONES[status]}>{MACHINE_STATUS_LABELS[status]}</Badge>;
}

export const NC_TYPE_LABELS: Record<EntityOf<'non_conformities'>['type'], string> = {
  casse: 'Casse',
  defaut_matiere: 'Défaut matière',
  erreur_cote: 'Erreur de cote',
  finition: 'Défaut de finition',
  autre: 'Autre',
};

export { MACHINE_TYPE_LABELS, OPERATION_TYPE_LABELS };

export function formatMinutes(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

/** Correspondances id → libellé pour l'atelier (projets, machines, employés). */
export function useProductionLookups() {
  const projects = useList('projects', { orderBy: { field: 'code', direction: 'desc' } });
  const machines = useList('machines', { orderBy: { field: 'code' } });
  const employees = useList('employees', {
    where: { status: ['actif'] },
    orderBy: { field: 'last_name' },
  });
  return useMemo(() => {
    const projectById = new Map((projects.data ?? []).map((p) => [p.id, p]));
    const machineById = new Map((machines.data ?? []).map((m) => [m.id, m]));
    const employeeById = new Map((employees.data ?? []).map((e) => [e.id, e]));
    return {
      projects: projects.data ?? [],
      machines: machines.data ?? [],
      employees: employees.data ?? [],
      employeesError: employees.error,
      projectById,
      machineById,
      employeeById,
      projectLabel: (id: string | null | undefined) => {
        const p = id ? projectById.get(id) : undefined;
        return p ? `${p.code} · ${p.name}` : '—';
      },
      machineName: (id: string | null | undefined) => (id && machineById.get(id)?.name) || '—',
      employeeName: (id: string | null | undefined) => {
        const e = id ? employeeById.get(id) : undefined;
        return e ? `${e.first_name} ${e.last_name}` : id ? 'Opérateur' : '—';
      },
    };
  }, [projects.data, machines.data, employees.data, employees.error]);
}
