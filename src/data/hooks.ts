import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import type { EntityName, EntityOf, InputOf } from '@/domain';
import { useDataSource } from './DataContext';
import type { ListQuery, Page } from './repository';

/**
 * Hooks TanStack Query génériques au-dessus des repositories.
 * Clés de cache : [entité, 'list' | 'page' | 'count' | 'one', paramètres].
 * Toute mutation invalide toutes les requêtes de l'entité concernée.
 */
export const queryKeys = {
  all: (entity: EntityName) => [entity] as const,
  list: (entity: EntityName, query?: unknown) => [entity, 'list', query ?? {}] as const,
  page: (entity: EntityName, query?: unknown) => [entity, 'page', query ?? {}] as const,
  count: (entity: EntityName, query?: unknown) => [entity, 'count', query ?? {}] as const,
  one: (entity: EntityName, id: string | null | undefined) => [entity, 'one', id ?? null] as const,
};

type QueryOpts<T> = Omit<UseQueryOptions<T, Error, T, readonly unknown[]>, 'queryKey' | 'queryFn'>;

export function useList<K extends EntityName>(
  entity: K,
  query?: ListQuery<EntityOf<K>>,
  options?: QueryOpts<EntityOf<K>[]>,
) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.list(entity, query),
    queryFn: () => ds.repo(entity).list(query),
    ...options,
  });
}

export function usePage<K extends EntityName>(
  entity: K,
  query?: ListQuery<EntityOf<K>>,
  options?: QueryOpts<Page<EntityOf<K>>>,
) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.page(entity, query),
    queryFn: () => ds.repo(entity).page(query),
    placeholderData: (prev) => prev,
    ...options,
  });
}

export function useCount<K extends EntityName>(
  entity: K,
  query?: ListQuery<EntityOf<K>>,
  options?: QueryOpts<number>,
) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.count(entity, query),
    queryFn: () => ds.repo(entity).count(query),
    ...options,
  });
}

export function useEntity<K extends EntityName>(
  entity: K,
  id: string | null | undefined,
  options?: QueryOpts<EntityOf<K> | null>,
) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.one(entity, id),
    queryFn: () => (id ? ds.repo(entity).get(id) : Promise.resolve(null)),
    enabled: Boolean(id),
    ...options,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return (entities: EntityName[]) =>
    Promise.all(entities.map((e) => qc.invalidateQueries({ queryKey: queryKeys.all(e) })));
}

/** `also` : autres entités à rafraîchir (ex. créer un paiement → rafraîchir 'invoices'). */
export function useCreate<K extends EntityName>(entity: K, also: EntityName[] = []) {
  const ds = useDataSource();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: InputOf<K>) => ds.repo(entity).create(input),
    onSuccess: () => invalidate([entity, ...also]),
  });
}

export function useUpdate<K extends EntityName>(entity: K, also: EntityName[] = []) {
  const ds = useDataSource();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<InputOf<K>> }) =>
      ds.repo(entity).update(id, patch),
    onSuccess: () => invalidate([entity, ...also]),
  });
}

export function useRemove<K extends EntityName>(entity: K, also: EntityName[] = []) {
  const ds = useDataSource();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => ds.repo(entity).remove(id),
    onSuccess: () => invalidate([entity, ...also]),
  });
}

export function useRestore<K extends EntityName>(entity: K, also: EntityName[] = []) {
  const ds = useDataSource();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => ds.repo(entity).restore(id),
    onSuccess: () => invalidate([entity, ...also]),
  });
}
