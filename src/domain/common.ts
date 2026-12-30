import { z } from 'zod';

/**
 * Briques communes du modèle de domaine.
 *
 * Conventions (identiques côté PostgreSQL / Supabase et côté IndexedDB) :
 * - noms de champs en snake_case, identiques aux colonnes SQL (aucune conversion) ;
 * - clés UUID ;
 * - montants en ENTIERS FCFA (XOF n'a pas de décimales) ;
 * - dimensions en MILLIMÈTRES (entiers) ;
 * - dates métier « YYYY-MM-DD », horodatages ISO 8601 ;
 * - suppression logique via `deleted_at`.
 *
 * Les helpers ci-dessous portent une « description » lue par scripts/generate-sql.ts
 * pour produire le bon type SQL. Utilisez-les dans tous les schémas d'entités.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export const zId = () => z.string().uuid();
/** Clé étrangère vers `table`. */
export const zFk = (table: string) => z.string().uuid().describe(`fk:${table}`);
/** Montant entier en FCFA (bigint en SQL). */
export const zMoney = () => z.number().int().describe('money');
/** Dimension entière en millimètres. */
export const zMm = () => z.number().int().nonnegative().describe('mm');
/** Date métier YYYY-MM-DD. */
export const zDate = () => z.string().regex(DATE_RE, 'Date invalide (AAAA-MM-JJ)').describe('date');
/** Heure HH:mm (stockée en texte). */
export const zTime = () => z.string().regex(TIME_RE, 'Heure invalide (HH:mm)').describe('time');
/** Horodatage ISO 8601. */
export const zTimestamp = () => z.string().datetime({ offset: true }).describe('timestamp');
/** Décimal (quantités, m², taux). */
export const zDecimal = () => z.number().describe('decimal');
/** Entier simple. */
export const zInt = () => z.number().int();
/** JSON libre (jsonb). */
export const zJson = () => z.unknown().describe('json');
export const zText = () => z.string().trim();
export const zPhone = () => z.string().trim().min(8, 'Numéro trop court');

/** Champs techniques présents sur toutes les tables. */
export const baseShape = {
  id: zId(),
  created_at: zTimestamp(),
  updated_at: zTimestamp(),
  created_by: zFk('users').nullable(),
  deleted_at: zTimestamp().nullable(),
};

export const baseEntitySchema = z.object(baseShape);
export type BaseEntity = z.infer<typeof baseEntitySchema>;
export type BaseField = keyof BaseEntity;
export const BASE_FIELDS: BaseField[] = [
  'id',
  'created_at',
  'updated_at',
  'created_by',
  'deleted_at',
];

/**
 * Ressource de permission (RBAC) qui protège une table.
 * Une permission complète s'écrit `${resource}.${action}`, ex. `clients.create`.
 */
export type Resource =
  | 'dashboard'
  | 'clients'
  | 'leads'
  | 'quotes'
  | 'orders'
  | 'invoices'
  | 'payments'
  | 'projects'
  | 'sav'
  | 'production'
  | 'machines'
  | 'stock'
  | 'suppliers'
  | 'purchases'
  | 'hr.employees'
  | 'hr.contracts'
  | 'hr.attendance'
  | 'hr.leaves'
  | 'hr.payroll'
  | 'hr.safety'
  | 'finance'
  | 'reports'
  | 'documents'
  | 'notifications'
  | 'costs'
  | 'system.users'
  | 'system.roles'
  | 'system.settings'
  | 'system.audit'
  | 'system.backups';

export interface EntityDefinition<TName extends string, TShape extends z.ZodRawShape> {
  /** Nom de la table SQL / du store IndexedDB. */
  table: TName;
  /** Libellé français (singulier / pluriel). */
  label: { one: string; many: string };
  /** Ressource RBAC qui protège la table. */
  resource: Resource;
  /** Schéma complet (avec champs techniques). */
  schema: z.ZodObject<typeof baseShape & TShape>;
  /** Schéma de saisie (sans champs techniques) : à utiliser dans les formulaires. */
  input: z.ZodObject<TShape>;
  /** Champs utilisés par la recherche plein texte. */
  search: string[];
  /** Champs indexés en plus des clés étrangères. */
  indexes: string[];
  /** Contraintes d'unicité (hors suppression logique). */
  unique: string[];
}

/** Les champs `nullable()` deviennent optionnels à la saisie (défaut `null`). */
export type NullDefaults<S extends z.ZodRawShape> = {
  [K in keyof S]: S[K] extends z.ZodNullable<z.ZodTypeAny> ? z.ZodDefault<S[K]> : S[K];
};

function withNullDefaults<S extends z.ZodRawShape>(shape: S): NullDefaults<S> {
  const out: Record<string, z.ZodTypeAny> = {};
  for (const [key, type] of Object.entries(shape)) {
    out[key] = type instanceof z.ZodNullable ? type.default(null) : type;
  }
  return out as NullDefaults<S>;
}

export function defineEntity<TName extends string, TShape extends z.ZodRawShape>(def: {
  table: TName;
  label: { one: string; many: string };
  resource: Resource;
  shape: TShape;
  search?: string[];
  indexes?: string[];
  unique?: string[];
}): EntityDefinition<TName, NullDefaults<TShape>> {
  const shape = withNullDefaults(def.shape);
  const input = z.object(shape);
  const schema = z.object({ ...baseShape, ...shape }) as z.ZodObject<
    typeof baseShape & NullDefaults<TShape>
  >;
  return {
    table: def.table,
    label: def.label,
    resource: def.resource,
    schema,
    input,
    search: def.search ?? [],
    indexes: def.indexes ?? [],
    unique: def.unique ?? [],
  };
}

/* ----------------------------- Énumérations métier ----------------------------- */

export const PROJECT_TYPES = [
  'plan_travail',
  'escalier',
  'dallage',
  'facade',
  'vasque',
  'salle_de_bain',
  'cheminee',
  'funeraire',
  'autre',
] as const;
export const projectTypeSchema = z.enum(PROJECT_TYPES);
export type ProjectType = z.infer<typeof projectTypeSchema>;
export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  plan_travail: 'Plan de travail',
  escalier: 'Escalier',
  dallage: 'Dallage',
  facade: 'Façade',
  vasque: 'Vasque',
  salle_de_bain: 'Salle de bain',
  cheminee: 'Cheminée',
  funeraire: 'Funéraire',
  autre: 'Autre',
};

export const FINISHES = ['poli', 'adouci', 'flamme', 'boucharde', 'brosse', 'vieilli'] as const;
export const finishSchema = z.enum(FINISHES);
export type Finish = z.infer<typeof finishSchema>;
export const FINISH_LABELS: Record<Finish, string> = {
  poli: 'Poli',
  adouci: 'Adouci',
  flamme: 'Flammé',
  boucharde: 'Bouchardé',
  brosse: 'Brossé',
  vieilli: 'Vieilli',
};

export const PAYMENT_METHODS = ['especes', 'virement', 'cheque', 'effet', 'mobile_money'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  especes: 'Espèces',
  virement: 'Virement',
  cheque: 'Chèque',
  effet: 'Effet',
  mobile_money: 'Mobile Money (T-Money / Flooz)',
};

export const UNITS = ['m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h'] as const;
export const unitSchema = z.enum(UNITS);
export type Unit = z.infer<typeof unitSchema>;
export const UNIT_LABELS: Record<Unit, string> = {
  m2: 'm²',
  ml: 'ml',
  u: 'u',
  forfait: 'forfait',
  kg: 'kg',
  l: 'L',
  h: 'h',
};

export const PRIORITIES = ['basse', 'normale', 'haute', 'urgente'] as const;
export const prioritySchema = z.enum(PRIORITIES);
export type Priority = z.infer<typeof prioritySchema>;
