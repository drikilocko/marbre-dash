import { entities, type EntityName, type EntityOf, type InputOf } from '@/domain';
import {
  normalizeOrder,
  RepositoryError,
  type ActorContext,
  type DataSource,
  type ListQuery,
  type Page,
  type Primitive,
  type Repository,
} from '../repository';
import {
  assertAllowed,
  diff,
  NON_AUDITED,
  newId,
  normalizeText,
  nowIso,
  prepareCreate,
  prepareUpdate,
} from '../shared';
import type { ArtechDexie } from './db';

type Row = Record<string, unknown>;

function matchesWhere(row: Row, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  for (const [key, expected] of Object.entries(where)) {
    if (expected === undefined) continue;
    const actual = row[key] ?? null;
    if (Array.isArray(expected)) {
      if (!expected.includes(actual as Primitive)) return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1; // nulls en dernier
  if (b === null || b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'fr', { numeric: true });
}

/** Repository IndexedDB (Dexie). Filtrage en mémoire : adapté à quelques dizaines de milliers de lignes. */
export class LocalRepository<K extends EntityName> implements Repository<K> {
  constructor(
    public readonly entity: K,
    private readonly db: ArtechDexie,
    private readonly getActor: () => ActorContext | null,
  ) {}

  private get table() {
    return this.db.store(this.entity);
  }

  private async filtered(query: ListQuery<EntityOf<K>> = {}): Promise<Row[]> {
    const where = query.where as Record<string, unknown> | undefined;
    let rows: Row[];
    // Utilise un index Dexie si une égalité simple porte sur un champ indexé.
    const indexed = new Set(this.table.schema.indexes.map((i) => i.name));
    const first = where
      ? Object.entries(where).find(
          ([k, v]) => indexed.has(k) && (typeof v === 'string' || typeof v === 'number'),
        )
      : undefined;
    if (first) {
      rows = await this.table
        .where(first[0])
        .equals(first[1] as string | number)
        .toArray();
    } else {
      rows = await this.table.toArray();
    }

    const search = query.search?.trim() ? normalizeText(query.search.trim()) : '';
    const searchFields = entities[this.entity].search;
    const tokens = search.split(/\s+/).filter(Boolean);

    rows = rows.filter((r) => {
      if (!query.includeDeleted && r.deleted_at) return false;
      if (!matchesWhere(r, where)) return false;
      for (const range of query.ranges ?? []) {
        const v = r[range.field] as string | number | null | undefined;
        if (v === null || v === undefined) return false;
        if (range.gte !== undefined && v < range.gte) return false;
        if (range.gt !== undefined && v <= range.gt) return false;
        if (range.lte !== undefined && v > range.lte) return false;
        if (range.lt !== undefined && v >= range.lt) return false;
      }
      if (tokens.length) {
        const hay = normalizeText(searchFields.map((f) => r[f] ?? '').join(' '));
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const order = normalizeOrder(query.orderBy);
    if (order.length) {
      rows.sort((a, b) => {
        for (const o of order) {
          const c = compare(a[o.field], b[o.field]);
          if (c !== 0) return o.direction === 'desc' ? -c : c;
        }
        return 0;
      });
    }
    return rows;
  }

  async list(query: ListQuery<EntityOf<K>> = {}): Promise<EntityOf<K>[]> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const rows = await this.filtered(query);
    const start = query.offset ?? 0;
    const end = query.limit !== undefined ? start + query.limit : undefined;
    return rows.slice(start, end) as EntityOf<K>[];
  }

  async page(query: ListQuery<EntityOf<K>> = {}): Promise<Page<EntityOf<K>>> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const rows = await this.filtered(query);
    const start = query.offset ?? 0;
    const end = query.limit !== undefined ? start + query.limit : undefined;
    return { rows: rows.slice(start, end) as EntityOf<K>[], total: rows.length };
  }

  async count(query: ListQuery<EntityOf<K>> = {}): Promise<number> {
    assertAllowed(this.getActor(), this.entity, 'view');
    return (await this.filtered(query)).length;
  }

  async get(id: string): Promise<EntityOf<K> | null> {
    assertAllowed(this.getActor(), this.entity, 'view');
    const row = await this.table.get(id);
    if (!row || row.deleted_at) return null;
    return row as EntityOf<K>;
  }

  async getOrThrow(id: string): Promise<EntityOf<K>> {
    const row = await this.get(id);
    if (!row)
      throw new RepositoryError('not_found', `${entities[this.entity].label.one} introuvable.`);
    return row;
  }

  private async assertUnique(row: Row): Promise<void> {
    for (const constraint of entities[this.entity].unique) {
      const fields = constraint.split(',');
      const values = fields.map((f) => row[f]);
      if (values.some((v) => v === null || v === undefined)) continue;
      const candidates =
        fields.length === 1 && this.table.schema.indexes.some((i) => i.name === fields[0])
          ? await this.table
              .where(fields[0]!)
              .equals(values[0] as string)
              .toArray()
          : await this.table.toArray();
      const clash = candidates.find(
        (c) => c.id !== row.id && !c.deleted_at && fields.every((f, i) => c[f] === values[i]),
      );
      if (clash) {
        throw new RepositoryError(
          'conflict',
          `${entities[this.entity].label.one} : la valeur « ${values.join(' / ')} » existe déjà (${fields.join(', ')}).`,
        );
      }
    }
  }

  private async audit(
    action: 'create' | 'update' | 'delete' | 'restore',
    id: string,
    oldV: unknown,
    newV: unknown,
  ) {
    if (NON_AUDITED.has(this.entity)) return;
    const ts = nowIso();
    const actor = this.getActor();
    await this.db.store('audit_logs').add({
      id: newId(),
      created_at: ts,
      updated_at: ts,
      created_by: actor?.userId ?? null,
      deleted_at: null,
      user_id: actor?.userId ?? null,
      action,
      entity: this.entity,
      entity_id: id,
      old_values: oldV ?? null,
      new_values: newV ?? null,
    });
  }

  async create(input: InputOf<K>): Promise<EntityOf<K>> {
    const actor = this.getActor();
    assertAllowed(actor, this.entity, 'create');
    const row = prepareCreate(this.entity, input, actor);
    await this.assertUnique(row as Row);
    await this.db.transaction('rw', [this.table, this.db.store('audit_logs')], async () => {
      await this.table.add(row as Row);
      await this.audit('create', row.id, null, row);
    });
    return row;
  }

  async createMany(inputs: InputOf<K>[]): Promise<EntityOf<K>[]> {
    const actor = this.getActor();
    assertAllowed(actor, this.entity, 'create');
    const rows = inputs.map((i) => prepareCreate(this.entity, i, actor));
    await this.table.bulkAdd(rows as Row[]);
    return rows;
  }

  async update(id: string, patch: Partial<InputOf<K>>): Promise<EntityOf<K>> {
    assertAllowed(this.getActor(), this.entity, 'update');
    const existing = (await this.table.get(id)) as EntityOf<K> | undefined;
    if (!existing || (existing as Row).deleted_at) {
      throw new RepositoryError('not_found', `${entities[this.entity].label.one} introuvable.`);
    }
    const next = prepareUpdate(this.entity, existing, patch);
    await this.assertUnique(next as Row);
    const d = diff(existing as Row, next as Row);
    await this.db.transaction('rw', [this.table, this.db.store('audit_logs')], async () => {
      await this.table.put(next as Row);
      await this.audit('update', id, d.old, d.new);
    });
    return next;
  }

  async remove(id: string): Promise<void> {
    assertAllowed(this.getActor(), this.entity, 'delete');
    const existing = await this.table.get(id);
    if (!existing)
      throw new RepositoryError('not_found', `${entities[this.entity].label.one} introuvable.`);
    if (existing.deleted_at) return;
    const ts = nowIso();
    await this.db.transaction('rw', [this.table, this.db.store('audit_logs')], async () => {
      await this.table.update(id, { deleted_at: ts, updated_at: ts });
      await this.audit('delete', id, existing, null);
    });
  }

  async restore(id: string): Promise<EntityOf<K>> {
    assertAllowed(this.getActor(), this.entity, 'delete');
    const existing = await this.table.get(id);
    if (!existing)
      throw new RepositoryError('not_found', `${entities[this.entity].label.one} introuvable.`);
    const row = { ...existing, deleted_at: null, updated_at: nowIso() };
    await this.assertUnique(row);
    await this.table.put(row);
    await this.audit('restore', id, null, row);
    return row as EntityOf<K>;
  }
}

export class LocalDataSource implements DataSource {
  readonly kind = 'local' as const;
  private actor: ActorContext | null = null;
  private cache = new Map<EntityName, Repository<EntityName>>();

  constructor(public readonly db: ArtechDexie) {}

  repo<K extends EntityName>(entity: K): Repository<K> {
    let r = this.cache.get(entity);
    if (!r) {
      r = new LocalRepository(
        entity,
        this.db,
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
