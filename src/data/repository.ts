import type { ZodError } from 'zod';
import type { EntityName, EntityOf, InputOf } from '@/domain';

/**
 * Contrat d'accès aux données, identique pour tous les adaptateurs
 * (LOCAL IndexedDB/Dexie et Supabase/PostgreSQL).
 *
 * L'UI ne parle JAMAIS directement à Dexie ou à Supabase : elle passe par
 * `useDataSource().repo('clients')` ou par les hooks de `@/data/hooks`.
 */

export type Primitive = string | number | boolean | null;

/** Égalité ; un tableau signifie « IN (…) » ; `null` signifie « IS NULL ». */
export type WhereClause<T> = { [K in keyof T]?: Primitive | readonly Primitive[] };

export interface RangeFilter<T> {
  field: keyof T & string;
  gte?: string | number;
  lte?: string | number;
  gt?: string | number;
  lt?: string | number;
}

export interface OrderBy<T> {
  field: keyof T & string;
  direction?: 'asc' | 'desc';
}

export interface ListQuery<T> {
  where?: WhereClause<T>;
  ranges?: RangeFilter<T>[];
  /** Recherche insensible à la casse sur les champs `search` de l'entité. */
  search?: string;
  orderBy?: OrderBy<T> | OrderBy<T>[];
  limit?: number;
  offset?: number;
  /** Inclure les lignes supprimées logiquement. */
  includeDeleted?: boolean;
}

export interface Page<T> {
  rows: T[];
  total: number;
}

export interface Repository<K extends EntityName> {
  readonly entity: K;
  list(query?: ListQuery<EntityOf<K>>): Promise<EntityOf<K>[]>;
  page(query?: ListQuery<EntityOf<K>>): Promise<Page<EntityOf<K>>>;
  count(
    query?: Pick<ListQuery<EntityOf<K>>, 'where' | 'ranges' | 'search' | 'includeDeleted'>,
  ): Promise<number>;
  get(id: string): Promise<EntityOf<K> | null>;
  /** Comme get() mais lève RepositoryError('not_found'). */
  getOrThrow(id: string): Promise<EntityOf<K>>;
  create(input: InputOf<K>): Promise<EntityOf<K>>;
  createMany(inputs: InputOf<K>[]): Promise<EntityOf<K>[]>;
  update(id: string, patch: Partial<InputOf<K>>): Promise<EntityOf<K>>;
  /** Suppression LOGIQUE (deleted_at). Annulable avec restore(). */
  remove(id: string): Promise<void>;
  restore(id: string): Promise<EntityOf<K>>;
}

/** Contexte de l'utilisateur connecté (created_by, contrôle des permissions). */
export interface ActorContext {
  userId: string | null;
  permissions: readonly string[];
}

export interface DataSource {
  readonly kind: 'local' | 'supabase';
  repo<K extends EntityName>(entity: K): Repository<K>;
  setActor(actor: ActorContext | null): void;
  getActor(): ActorContext | null;
}

export type RepositoryErrorCode =
  'not_found' | 'validation' | 'conflict' | 'forbidden' | 'network' | 'unknown';

export class RepositoryError extends Error {
  constructor(
    public readonly code: RepositoryErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }

  static fromZod(entity: string, error: ZodError): RepositoryError {
    const first = error.issues[0];
    const where = first?.path.join('.') || entity;
    return new RepositoryError(
      'validation',
      `Données invalides (${where}) : ${first?.message ?? 'erreur de validation'}`,
      error.issues,
    );
  }
}

export function isRepositoryError(e: unknown): e is RepositoryError {
  return e instanceof RepositoryError;
}

/** Message utilisateur en français pour n'importe quelle erreur. */
export function errorMessage(e: unknown): string {
  if (e instanceof RepositoryError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Une erreur inattendue est survenue.';
}

export function normalizeOrder<T>(order: ListQuery<T>['orderBy']): OrderBy<T>[] {
  if (!order) return [];
  return Array.isArray(order) ? order : [order as OrderBy<T>];
}
