import { ENTITY_NAMES } from '@/domain';
import type { ArtechDexie } from '../local/db';
import { generateSeed, type SeedOptions } from './generate';

export { DEMO_EMAILS, generateSeed } from './generate';
export type { SeedData } from './types';

/** Incrémentez pour forcer un nouveau seed chez tous les postes en mode local. */
export const SEED_VERSION = 1;

/** Remplit la base locale si elle est vide ou si la version du seed a changé. */
export async function ensureLocalSeed(db: ArtechDexie, options?: SeedOptions): Promise<boolean> {
  const meta = await db.meta.get('seed_version');
  if (meta?.value === SEED_VERSION) return false;
  await resetLocalDatabase(db, options);
  return true;
}

/** Efface toutes les données locales et recharge les données de démonstration. */
export async function resetLocalDatabase(db: ArtechDexie, options?: SeedOptions): Promise<void> {
  const data = generateSeed(options);
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear();
    for (const name of ENTITY_NAMES) {
      const rows = data[name] as unknown as Record<string, unknown>[];
      if (rows.length) await db.store(name).bulkAdd(rows);
    }
    await db.meta.put({ key: 'seed_version', value: SEED_VERSION });
    await db.meta.put({ key: 'seeded_at', value: new Date().toISOString() });
  });
}
