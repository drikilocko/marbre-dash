import { useMemo } from 'react';
import { useList } from '@/data';
import type { Client } from '@/domain';

/** Index id → client (pour afficher les noms dans les listes). */
export function useClientIndex() {
  const q = useList('clients', { orderBy: { field: 'name' } });
  const map = useMemo(
    () => new Map<string, Client>((q.data ?? []).map((c) => [c.id, c])),
    [q.data],
  );
  return {
    map,
    query: q,
    name: (id: string | null | undefined) => (id ? (map.get(id)?.name ?? '—') : '—'),
  };
}
