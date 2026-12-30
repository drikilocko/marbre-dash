import { useMemo } from 'react';
import { useList } from '@/data/hooks';
import type { Client, Employee } from '@/domain';

export const employeeName = (e: Pick<Employee, 'first_name' | 'last_name'>) =>
  `${e.first_name} ${e.last_name}`;

/** Tables de correspondance id → libellé utilisées par plusieurs écrans du module. */
export function useLookups() {
  const clients = useList('clients', { orderBy: { field: 'name' } });
  const employees = useList('employees', {
    where: { status: ['actif', 'en_conge'] },
    orderBy: { field: 'last_name' },
  });
  const positions = useList('positions');

  return useMemo(() => {
    const clientById = new Map<string, Client>((clients.data ?? []).map((c) => [c.id, c]));
    const employeeById = new Map<string, Employee>((employees.data ?? []).map((e) => [e.id, e]));
    const posCategory = new Map((positions.data ?? []).map((p) => [p.id, p.category]));
    const posers = (employees.data ?? []).filter(
      (e) => posCategory.get(e.position_id) === 'pose',
    );
    return {
      clients: clients.data ?? [],
      employees: employees.data ?? [],
      /** Poseurs (catégorie de poste « pose ») ; tous les employés si aucun. */
      posers: posers.length ? posers : (employees.data ?? []),
      clientName: (id: string | null | undefined) => (id ? clientById.get(id)?.name : null) ?? '—',
      employeeLabel: (id: string | null | undefined) => {
        const e = id ? employeeById.get(id) : undefined;
        return e ? employeeName(e) : '—';
      },
      loading: clients.isPending || employees.isPending,
    };
  }, [clients.data, employees.data, positions.data, clients.isPending, employees.isPending]);
}

/** Véhicules déjà utilisés (suggestions de saisie). */
export function useVehicles(): string[] {
  const installations = useList('installations');
  return useMemo(
    () =>
      [...new Set((installations.data ?? []).map((i) => i.vehicle).filter((v): v is string => !!v))].sort(),
    [installations.data],
  );
}
