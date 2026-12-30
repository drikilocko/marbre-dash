import { useMemo } from 'react';
import { usePermissions } from '@/auth';
import { useList } from '@/data/hooks';
import type { Datasets, DatasetKey, ReportContext } from '../api/reports';

/** Charge seulement les tables demandées (et autorisées pour le rôle). */
export function useReportData(needs: readonly DatasetKey[]) {
  const { can } = usePermissions();
  const want = (k: DatasetKey, perm: string) => needs.includes(k) && can(perm);
  const invoices = useList('invoices', undefined, { enabled: want('invoices', 'invoices.view') });
  const payments = useList('payments', undefined, { enabled: want('payments', 'payments.view') });
  const projects = useList('projects', undefined, { enabled: want('projects', 'projects.view') });
  const quotes = useList('quotes', undefined, { enabled: want('quotes', 'quotes.view') });
  const quoteLines = useList('quote_lines', undefined, { enabled: want('quote_lines', 'quotes.view') });
  const attendances = useList('attendances', undefined, { enabled: want('attendances', 'hr.attendance.view') });
  const timeEntries = useList('time_entries', undefined, { enabled: want('time_entries', 'production.view') });
  const expenses = useList('expenses', undefined, { enabled: want('expenses', 'finance.view') });
  const queries = { invoices, payments, projects, quotes, quote_lines: quoteLines, attendances, time_entries: timeEntries, expenses };

  const active = needs.map((k) => queries[k]);
  const loading = active.some((q) => q.isLoading);
  const error = active.find((q) => q.error)?.error ?? null;
  const data = useMemo<Datasets>(
    () => ({
      invoices: invoices.data ?? [],
      payments: payments.data ?? [],
      projects: projects.data ?? [],
      quotes: quotes.data ?? [],
      quote_lines: quoteLines.data ?? [],
      attendances: attendances.data ?? [],
      time_entries: timeEntries.data ?? [],
      expenses: expenses.data ?? [],
    }),
    [invoices.data, payments.data, projects.data, quotes.data, quoteLines.data, attendances.data, timeEntries.data, expenses.data],
  );
  return { data, loading, error, refetch: () => active.forEach((q) => void q.refetch()) };
}

/** Libellés partagés par les rapports et les analyses. */
export function useReportContext(today: string): ReportContext & {
  clients: { value: string; label: string }[];
  materials: { value: string; label: string }[];
  employees: { value: string; label: string }[];
} {
  const { can } = usePermissions();
  const clients = useList('clients', { orderBy: { field: 'name' } }, { enabled: can('clients.view') });
  const materials = useList('materials', { orderBy: { field: 'name' } }, { enabled: can('stock.view') });
  const employees = useList('employees', { orderBy: { field: 'last_name' } }, { enabled: can('hr.employees.view') });
  const projects = useList('projects', undefined, { enabled: can('projects.view') });
  return useMemo(() => {
    const c = new Map((clients.data ?? []).map((x) => [x.id, x.name]));
    const m = new Map((materials.data ?? []).map((x) => [x.id, x.name]));
    const e = new Map((employees.data ?? []).map((x) => [x.id, `${x.first_name} ${x.last_name}`]));
    const p = new Map((projects.data ?? []).map((x) => [x.id, `${x.code} · ${x.name}`]));
    return {
      today,
      clientName: (id) => (id ? (c.get(id) ?? 'Client') : '—'),
      materialName: (id) => (id ? (m.get(id) ?? 'Matière') : '—'),
      employeeName: (id) => (id ? (e.get(id) ?? 'Employé') : '—'),
      projectLabel: (id) => (id ? (p.get(id) ?? 'Projet') : '—'),
      clients: [...c].map(([value, label]) => ({ value, label })),
      materials: [...m].map(([value, label]) => ({ value, label })),
      employees: [...e].map(([value, label]) => ({ value, label })),
    };
  }, [clients.data, materials.data, employees.data, projects.data, today]);
}
