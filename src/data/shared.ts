import { ZodError } from 'zod';
import { entities, type EntityName, type EntityOf, type InputOf } from '@/domain';
import { hasPermission, type Action } from '@/auth/rbac';
import { RepositoryError, type ActorContext } from './repository';

/** Tables non auditées (éviter la récursion / le bruit). */
export const NON_AUDITED: ReadonlySet<EntityName> = new Set(['audit_logs', 'notifications']);

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(): string {
  return crypto.randomUUID();
}

/** Contrôle de permission côté client (miroir de la RLS Supabase). */
export function assertAllowed(
  actor: ActorContext | null,
  entity: EntityName,
  action: Action,
): void {
  if (!actor) return; // système : seed, tests, tâches internes
  const resource = entities[entity].resource;
  if (!hasPermission(actor.permissions, `${resource}.${action}`)) {
    throw new RepositoryError(
      'forbidden',
      `Accès refusé : vous n'avez pas le droit « ${action} » sur « ${entities[entity].label.many} ».`,
    );
  }
}

function parseOrThrow<T>(entity: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ZodError) throw RepositoryError.fromZod(entity, e);
    throw e;
  }
}

/** Valide l'entrée, applique les défauts et ajoute les champs techniques. */
export function prepareCreate<K extends EntityName>(
  entity: K,
  input: InputOf<K>,
  actor: ActorContext | null,
  explicitId?: string,
): EntityOf<K> {
  const def = entities[entity];
  const data = parseOrThrow(entity, () => def.input.parse(input)) as Record<string, unknown>;
  const ts = nowIso();
  const maybeId = (input as { id?: unknown }).id;
  const row = {
    ...data,
    id: explicitId ?? (typeof maybeId === 'string' ? maybeId : newId()),
    created_at: ts,
    updated_at: ts,
    created_by: actor?.userId ?? null,
    deleted_at: null,
  };
  return parseOrThrow(entity, () => def.schema.parse(row)) as EntityOf<K>;
}

/** Fusionne un patch partiel et revalide la ligne complète. */
export function prepareUpdate<K extends EntityName>(
  entity: K,
  existing: EntityOf<K>,
  patch: Partial<InputOf<K>>,
): EntityOf<K> {
  const def = entities[entity];
  const clean: Record<string, unknown> = { ...(patch as Record<string, unknown>) };
  for (const f of ['id', 'created_at', 'created_by', 'deleted_at'] as const) delete clean[f];
  const merged = { ...(existing as Record<string, unknown>), ...clean, updated_at: nowIso() };
  return parseOrThrow(entity, () => def.schema.parse(merged)) as EntityOf<K>;
}

/** Différences champ par champ (pour le journal d'audit). */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { old: Record<string, unknown>; new: Record<string, unknown> } {
  const o: Record<string, unknown> = {};
  const n: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (key === 'updated_at') continue;
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      o[key] = before[key] ?? null;
      n[key] = after[key] ?? null;
    }
  }
  return { old: o, new: n };
}

/** Normalise pour la recherche : minuscules, sans accents. */
export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
