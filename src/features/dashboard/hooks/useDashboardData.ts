import { useMemo } from 'react';
import { usePermissions } from '@/auth';
import { useList } from '@/data/hooks';
import type { EntityName, EntityOf } from '@/domain';
import type { ListQuery } from '@/data/repository';
import { todayIso } from '@/lib/format';
import { lastMonths, periodRange } from '@/lib/period';
import { addDays } from '../api/kpis';

/** Rafraîchissement « en direct » : toutes les 2 minutes, données fraîches pendant 1 minute. */
const LIVE = { staleTime: 60_000, refetchInterval: 120_000 } as const;

function useGatedList<K extends EntityName>(
  entity: K,
  allowed: boolean,
  query?: ListQuery<EntityOf<K>>,
) {
  return useList(entity, query, { ...LIVE, enabled: allowed });
}

/**
 * Charge, selon les permissions du rôle, toutes les lignes utiles au tableau de bord.
 * Une entité interdite n'est jamais demandée (le repository refuserait l'accès) : elle vaut `null`.
 */
export function useDashboardData() {
  const { can } = usePermissions();
  const access = {
    invoices: can('invoices.view'),
    payments: can('payments.view'),
    orders: can('orders.view'),
    quotes: can('quotes.view'),
    leads: can('leads.view'),
    clients: can('clients.view'),
    stock: can('stock.view'),
    costs: can('costs.view'),
    projects: can('projects.view'),
    attendance: can('hr.attendance.view'),
    employees: can('hr.employees.view'),
    leaves: can('hr.leaves.view'),
    settings: can('system.settings.view'),
  };

  const queries = {
    invoices: useGatedList('invoices', access.invoices),
    payments: useGatedList('payments', access.payments),
    orders: useGatedList('orders', access.orders),
    quotes: useGatedList('quotes', access.quotes),
    quoteLines: useGatedList('quote_lines', access.quotes, { where: { kind: 'matiere' } }),
    leads: useGatedList('leads', access.leads),
    clients: useGatedList('clients', access.clients),
    materials: useGatedList('materials', access.stock),
    slabs: useGatedList('slabs', access.stock),
    consumables: useGatedList('consumables', access.stock),
    projects: useGatedList('projects', access.projects),
    installations: useGatedList('installations', access.projects),
    attendances: useGatedList('attendances', access.attendance, {
      ranges: [{ field: 'work_date', gte: addDays(todayIso(), -45) }],
    }),
    employees: useGatedList('employees', access.employees),
    leaves: useGatedList('leaves', access.leaves, { where: { status: 'en_attente' } }),
    settings: useGatedList('settings', access.settings, {
      where: { key: 'sales.monthly_target' },
    }),
  };

  const enabled = Object.values(queries).filter((q) => q.isEnabled);
  const loading = enabled.some((q) => q.isLoading);
  const failed = enabled.filter((q) => q.isError);
  const updatedAt = Math.max(0, ...enabled.map((q) => q.dataUpdatedAt));

  const today = todayIso();
  const months = useMemo(() => lastMonths(12, new Date(`${today}T12:00:00Z`)), [today]);

  return {
    access,
    queries,
    loading,
    error: failed[0]?.error ?? null,
    retry: () => failed.forEach((q) => void q.refetch()),
    refetchAll: () => enabled.forEach((q) => void q.refetch()),
    updatedAt: updatedAt || null,
    today,
    months,
    week: periodRange('week').current,
    year: periodRange('12m').current,
  };
}

export type DashboardData = ReturnType<typeof useDashboardData>;
