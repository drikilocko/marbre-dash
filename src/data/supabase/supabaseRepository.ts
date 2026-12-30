import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { entities, type EntityName, type EntityOf, type InputOf } from '@/domain';
import {
  normalizeOrder,
  RepositoryError,
  type ActorContext,
  type DataSource,
  type ListQuery,
  type Page,
  type Repository,
} from '../repository';
import { assertAllowed, nowIso, prepareCreate, prepareUpdate } from '../shared';

/* Le client Supabase est utilisé sans types générés : la validation se fait via Zod. */
type AnyQuery = {
  eq(c: string, v: unknown): AnyQuery;
  is(c: string, v: null): AnyQuery;
  in(c: string, v: readonly unknown[]): AnyQuery;
  gte(c: string, v: unknown): AnyQuery;
  lte(c: string, v: unknown): AnyQuery;
  gt(c: string, v: unknown): AnyQuery;
  lt(c: string, v: unknown): AnyQuery;
  or(filter: string): AnyQuery;
  order(c: string, o: { ascending: boolean; nullsFirst?: boolean }): AnyQuery;
  range(from: number, to: number): AnyQuery;
  limit(n: number): AnyQuery;
};

function mapError(entity: string, error: PostgrestError): RepositoryError {
  if (error.code === '23505')
    return new RepositoryError('conflict', `${entity} : cette valeur existe déjà.`, error);
  if (error.code === '42501' || error.code === 'PGRST301')
    return new RepositoryError(
      'forbidden',
      'Accès refusé par la sécurité de la base (RLS).',
      error,
    );
  if (error.code === 'PGRST116')
    return new RepositoryError('not_found', `${entity} introuvable.`, error);
  return new RepositoryError('unknown', error.message, error);
}

/** Échappe une saisie libre pour un filtre PostgREST `or=(…)`. */
function sanitize(term: string): string {
  return term.replace(/[,()%*\\]/g, ' ').trim();
}

export class SupabaseRepository<K extends EntityName> implements Repository<K> {
  constructor(
    public readonly entity: K,
    private readonly client: SupabaseClient,
    private readonly getActor: () => ActorContext | null,
  ) {}

  private get label() {
    return entities[this.entity].label.one;
  }

  private applyFilters(q: AnyQuery, query: ListQuery<EntityOf<K>>): AnyQuery {
    if (!query.includeDeleted) q = q.is('deleted_at', null);
    for (const [key, value] of Object.entries(query.where ?? {})) {
      if (value === undefined) continue;
      if (value === null) q = q.is(key, null);
      else if (Array.isArray(value)) q = q.in(key, value);
      else q = q.eq(key, value);
    }
    for (const r of query.ranges ?? []) {
      if (r.gte !== undefined) q = q.gte(r.field, r.gte);
      if (r.lte !== undefined) q = q.lte(r.field, r.lte);
      if (r.gt !== undefined) q = q.gt(r.field, r.gt);
      if (r.lt !== undefined) q = q.lt(r.field, r.lt);
    }
    const term = query.search ? sanitize(query.search) : '';
    const fields = entities[this.entity].search;
    if (term && fields.length) q = q.or(fields.map((f) => `${f}.ilike.%${term}%`).join(','));
    return q;
  }

  private build(query: ListQuery<EntityOf<K>>, withCount: boolean): AnyQuery {
    let q = this.client
      .from(this.entity)
      .select('*', withCount ? { count: 'exact' } : undefined) as unknown as AnyQuery;
    q = this.applyFilters(q, query);
    for (const o of normalizeOrder(query.orderBy)) {
      q = q.order(o.field, { ascending: o.direction !== 'desc', nullsFirst: false });
    }
    if (query.limit !== undefined) {
      const from = query.offset ?? 0;
      q = q.range(from, from + query.limit - 1);
    }
    return q;
  }

  async list(query: ListQuery<EntityOf<K>> = {}): Promise<EntityOf<K>[]> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const { data, error } = await (this.build(query, false) as unknown as PromiseLike<{
      data: unknown[] | null;
      error: PostgrestError | null;
    }>);
    if (error) throw mapError(this.label, error);
    return (data ?? []) as EntityOf<K>[];
  }

  async page(query: ListQuery<EntityOf<K>> = {}): Promise<Page<EntityOf<K>>> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const { data, error, count } = await (this.build(query, true) as unknown as PromiseLike<{
      data: unknown[] | null;
      error: PostgrestError | null;
      count: number | null;
    }>);
    if (error) throw mapError(this.label, error);
    return { rows: (data ?? []) as EntityOf<K>[], total: count ?? 0 };
  }

  async count(query: ListQuery<EntityOf<K>> = {}): Promise<number> {
    assertAllowed(this.getActor(), this.entity, 'view');
    let q = this.client
      .from(this.entity)
      .select('id', { count: 'exact', head: true }) as unknown as AnyQuery;
    q = this.applyFilters(q, query);
    const { error, count } = await (q as unknown as PromiseLike<{
      error: PostgrestError | null;
      count: number | null;
    }>);
    if (error) throw mapError(this.label, error);
    return count ?? 0;
  }

  async get(id: string): Promise<EntityOf<K> | null> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const { data, error } = await this.client
      .from(this.entity)
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw mapError(this.label, error);
    return (data as EntityOf<K> | null) ?? null;
  }

  async getOrThrow(id: string): Promise<EntityOf<K>> {
    const row = await this.get(id);
    if (!row) throw new RepositoryError('not_found', `${this.label} introuvable.`);
    return row;
  }

  async create(input: InputOf<K>): Promise<EntityOf<K>> {
    const actor = this.getActor();
    assertAllowed(actor, this.entity, 'create');
    const row = prepareCreate(this.entity, input, actor);
    const { data, error } = await this.client.from(this.entity).insert(row).select('*').single();
    if (error) throw mapError(this.label, error);
    return data as EntityOf<K>;
  }

  async createMany(inputs: InputOf<K>[]): Promise<EntityOf<K>[]> {
    const actor = this.getActor();
    assertAllowed(actor, this.entity, 'create');
    const rows = inputs.map((i) => prepareCreate(this.entity, i, actor));
    const { data, error } = await this.client.from(this.entity).insert(rows).select('*');
    if (error) throw mapError(this.label, error);
    return (data ?? []) as EntityOf<K>[];
  }

  async update(id: string, patch: Partial<InputOf<K>>): Promise<EntityOf<K>> {
    assertAllowed(this.getActor(), this.entity, 'update');
    const existing = await this.getOrThrow(id);
    const next = prepareUpdate(this.entity, existing, patch) as Record<string, unknown>;
    delete next.id;
    delete next.created_at;
    delete next.created_by;
    const { data, error } = await this.client
      .from(this.entity)
      .update(next)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw mapError(this.label, error);
    return data as EntityOf<K>;
  }

  async remove(id: string): Promise<void> {
    assertAllowed(this.getActor(), this.entity, 'delete');
    const { error } = await this.client
      .from(this.entity)
      .update({ deleted_at: nowIso() })
      .eq('id', id);
    if (error) throw mapError(this.label, error);
  }

  async restore(id: string): Promise<EntityOf<K>> {
    assertAllowed(this.getActor(), this.entity, 'delete');
    const { data, error } = await this.client
      .from(this.entity)
      .update({ deleted_at: null })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw mapError(this.label, error);
    return data as EntityOf<K>;
  }
}

export class SupabaseDataSource implements DataSource {
  readonly kind = 'supabase' as const;
  private actor: ActorContext | null = null;
  private cache = new Map<EntityName, Repository<EntityName>>();

  constructor(public readonly client: SupabaseClient) {}

  repo<K extends EntityName>(entity: K): Repository<K> {
    let r = this.cache.get(entity);
    if (!r) {
      r = new SupabaseRepository(
        entity,
        this.client,
        () => this.actor,
      ) as unknown as Repository<EntityName>;
      this.cache.set(entity, r);
    }
    return r as unknown as Repository<K>;
  }

  setActor(actor: ActorContext | null): void {
    this.actor = actor;
  }

  getActor(): ActorContext | null {
    return this.actor;
  }
}
