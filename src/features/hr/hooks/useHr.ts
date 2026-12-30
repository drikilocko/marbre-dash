import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { usePermissions } from '@/auth/usePermission';
import { useDataSource } from '@/data/DataContext';
import { useList } from '@/data/hooks';
import type { Department, Employee, EntityName, Position } from '@/domain';
import { hrAccess } from '../lib/access';
import {
  parseHolidays,
  parseLeaveSettings,
  parsePayrollSettings,
  parseWorkHours,
  SETTING_KEYS,
} from '../lib/settings';

/** Droits RH de l'utilisateur connecté. */
export function useHrAccess() {
  const { permissions } = usePermissions();
  return useMemo(() => hrAccess(permissions), [permissions]);
}

const KEYS = Object.values(SETTING_KEYS);

/**
 * Paramètres RH (paie, horaires, jours fériés, congés), avec valeurs par défaut de
 * démonstration si un paramètre est absent ou non lisible pour ce rôle.
 */
export function useHrSettings() {
  const query = useList('settings', { where: { key: KEYS } }, { retry: false });
  const { data, isError, isPending } = query;
  const parsed = useMemo(() => {
    const find = (k: string) => data?.find((s) => s.key === k) ?? null;
    return {
      payroll: parsePayrollSettings(find(SETTING_KEYS.payroll)?.value),
      workHours: parseWorkHours(find(SETTING_KEYS.workHours)?.value),
      holidays: parseHolidays(find(SETTING_KEYS.holidays)?.value),
      leaves: parseLeaveSettings(find(SETTING_KEYS.leaves)?.value),
      rows: {
        payroll: find(SETTING_KEYS.payroll),
        workHours: find(SETTING_KEYS.workHours),
        holidays: find(SETTING_KEYS.holidays),
        leaves: find(SETTING_KEYS.leaves),
      },
    };
  }, [data]);
  /** `readable` faux si les paramètres ne sont pas lisibles : on affiche alors les défauts. */
  return { query, isPending, readable: !isError, ...parsed };
}

/** Enregistre un paramètre (création si la clé n'existe pas encore). */
export function useSaveSetting() {
  const ds = useDataSource();
  const qc = useQueryClient();
  return useCallback(
    async (key: string, value: unknown, description: string) => {
      const repo = ds.repo('settings');
      const [existing] = await repo.list({ where: { key }, limit: 1 });
      if (existing) await repo.update(existing.id, { value });
      else await repo.create({ key, value, description });
      await qc.invalidateQueries({ queryKey: ['settings'] });
    },
    [ds, qc],
  );
}

/** Rafraîchit plusieurs entités après une opération métier multi-tables. */
export function useInvalidate() {
  const qc = useQueryClient();
  return useCallback(
    (...entities: EntityName[]) =>
      Promise.all(entities.map((e) => qc.invalidateQueries({ queryKey: [e] }))),
    [qc],
  );
}

/** Employés, postes et départements indexés par id. */
export function useHrLookups() {
  const employees = useList('employees', { orderBy: { field: 'last_name' } });
  const positions = useList('positions', { orderBy: { field: 'title' } });
  const departments = useList('departments', { orderBy: { field: 'name' } });
  const emp = employees.data;
  const pos = positions.data;
  const dep = departments.data;
  const maps = useMemo(() => {
    const employeeById = new Map<string, Employee>((emp ?? []).map((e) => [e.id, e]));
    const positionById = new Map<string, Position>((pos ?? []).map((p) => [p.id, p]));
    const departmentById = new Map<string, Department>((dep ?? []).map((d) => [d.id, d]));
    return {
      employeeById,
      positionById,
      departmentById,
      active: (emp ?? []).filter((e) => e.status !== 'sorti'),
      name: (id: string | null | undefined) => {
        const e = id ? employeeById.get(id) : undefined;
        return e ? `${e.first_name} ${e.last_name}` : '—';
      },
      positionTitle: (id: string | null | undefined) => (id && positionById.get(id)?.title) || '—',
      departmentName: (id: string | null | undefined) =>
        (id && departmentById.get(id)?.name) || '—',
    };
  }, [emp, pos, dep]);
  return { employees, positions, departments, ...maps };
}
