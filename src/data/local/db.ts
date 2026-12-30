import Dexie, { type Table } from 'dexie';
import { ENTITY_NAMES, entities, foreignKeysOf, type EntityName } from '@/domain';

/**
 * Base IndexedDB locale (mode hors ligne / démo).
 * Un store par entité, indexé sur : id, deleted_at, updated_at, toutes les clés
 * étrangères et les champs `indexes` déclarés dans le domaine.
 */
export const LOCAL_DB_NAME = 'artech-marbrerie';
export const LOCAL_DB_VERSION = 1;

export interface MetaRow {
  key: string;
  value: unknown;
}

export function storeSchema(name: EntityName): string {
  const def = entities[name];
  const fields = new Set<string>(['deleted_at', 'updated_at', 'created_at']);
  for (const fk of Object.keys(foreignKeysOf(name))) fields.add(fk);
  for (const idx of def.indexes) fields.add(idx);
  for (const u of def.unique) if (!u.includes(',')) fields.add(u);
  fields.delete('id');
  return ['id', ...fields].join(', ');
}

export class ArtechDexie extends Dexie {
  meta!: Table<MetaRow, string>;

  constructor(name = LOCAL_DB_NAME) {
    super(name);
    const stores: Record<string, string> = { meta: 'key' };
    for (const n of ENTITY_NAMES) stores[n] = storeSchema(n);
    this.version(LOCAL_DB_VERSION).stores(stores);
  }

  store(name: EntityName): Table<Record<string, unknown>, string> {
    return this.table(name);
  }
}
