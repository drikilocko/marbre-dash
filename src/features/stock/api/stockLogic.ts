import type { EntityOf } from '@/domain';
import { mmToM2 } from '@/lib/format';

/**
 * Logique métier PURE du stock (sans accès aux données) : testable et réutilisée par les écrans.
 * Conventions : dimensions en mm, surfaces en m² (arrondi 0,01), montants en FCFA entiers.
 */

type Slab = EntityOf<'slabs'>;
type Offcut = EntityOf<'offcuts'>;
type Material = EntityOf<'materials'>;
type Consumable = EntityOf<'consumables'>;

/** Surface d'une pièce rectangulaire (m², arrondi 0,01). */
export function slabArea(lengthMm: number, widthMm: number): number {
  if (lengthMm <= 0 || widthMm <= 0) return 0;
  return mmToM2(lengthMm, widthMm);
}

/** Statuts de tranche qui comptent dans le stock physique (valorisé). */
export const IN_STOCK_SLAB_STATUSES: readonly Slab['status'][] = [
  'disponible',
  'reservee',
  'en_decoupe',
];

/**
 * Coût moyen unitaire pondéré après une entrée :
 * CMUP = (Q_stock × CMUP_actuel + Q_entrée × Coût_entrée) / (Q_stock + Q_entrée), arrondi au FCFA.
 */
export function computeCmup(
  stockQty: number,
  currentCmup: number,
  inQty: number,
  inUnitCost: number,
): number {
  const q0 = Math.max(0, stockQty);
  const q1 = Math.max(0, inQty);
  if (q0 + q1 <= 0) return Math.round(inUnitCost || currentCmup);
  if (q0 <= 0) return Math.round(inUnitCost);
  return Math.round((q0 * currentCmup + q1 * inUnitCost) / (q0 + q1));
}

/** m² en stock (disponible + réservé + en découpe) par matière. */
export function stockAreaByMaterial(slabs: readonly Slab[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of slabs) {
    if (s.deleted_at || !IN_STOCK_SLAB_STATUSES.includes(s.status)) continue;
    out.set(s.material_id, round2((out.get(s.material_id) ?? 0) + s.area_m2));
  }
  return out;
}

/** m² DISPONIBLES (non réservés) par matière. */
export function availableAreaByMaterial(slabs: readonly Slab[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of slabs) {
    if (s.deleted_at || s.status !== 'disponible') continue;
    out.set(s.material_id, round2((out.get(s.material_id) ?? 0) + s.area_m2));
  }
  return out;
}

export interface ValuationRow {
  material_id: string;
  area_m2: number;
  cmup_m2: number;
  value: number;
}

/** Valorisation CMUP du stock de tranches (par matière) et des consommables. */
export function stockValuation(
  materials: readonly Material[],
  slabs: readonly Slab[],
  consumables: readonly Consumable[],
): { rows: ValuationRow[]; slabsTotal: number; consumablesTotal: number; total: number } {
  const areas = stockAreaByMaterial(slabs);
  const rows: ValuationRow[] = materials
    .map((m) => {
      const area = areas.get(m.id) ?? 0;
      return {
        material_id: m.id,
        area_m2: area,
        cmup_m2: m.cmup_m2,
        value: Math.round(area * m.cmup_m2),
      };
    })
    .filter((r) => r.area_m2 > 0)
    .sort((a, b) => b.value - a.value);
  const slabsTotal = rows.reduce((s, r) => s + r.value, 0);
  const consumablesTotal = consumables
    .filter((c) => !c.deleted_at)
    .reduce((s, c) => s + Math.round(Math.max(0, c.quantity) * c.unit_cost), 0);
  return { rows, slabsTotal, consumablesTotal, total: slabsTotal + consumablesTotal };
}

/* --------------------------------- Chutes --------------------------------- */

export interface OffcutCriteria {
  /** Longueur minimale (mm). */
  minLength?: number | null;
  /** Largeur minimale (mm). */
  minWidth?: number | null;
  materialId?: string | null;
  thicknessMm?: number | null;
  /** La pièce peut être tournée de 90° (par défaut oui : la pierre n'a pas de sens, sauf veinage). */
  allowRotation?: boolean;
  /** Statuts acceptés (par défaut : disponible). */
  statuses?: readonly Offcut['status'][];
}

/** La chute L × l peut-elle contenir une pièce a × b ? */
export function offcutFits(
  offcut: Pick<Offcut, 'length_mm' | 'width_mm'>,
  minLength: number,
  minWidth: number,
  allowRotation = true,
): boolean {
  const direct = offcut.length_mm >= minLength && offcut.width_mm >= minWidth;
  if (direct || !allowRotation) return direct;
  return offcut.length_mm >= minWidth && offcut.width_mm >= minLength;
}

/**
 * Recherche « quelle chute fait au moins L × l, telle matière, telle épaisseur ? ».
 * Résultat trié par surface croissante : on propose d'abord la plus petite chute qui convient
 * (moins de perte).
 */
export function searchOffcuts(offcuts: readonly Offcut[], criteria: OffcutCriteria): Offcut[] {
  const minL = Math.max(0, criteria.minLength ?? 0);
  const minW = Math.max(0, criteria.minWidth ?? 0);
  const statuses = criteria.statuses ?? ['disponible'];
  return offcuts
    .filter((o) => !o.deleted_at && statuses.includes(o.status))
    .filter((o) => !criteria.materialId || o.material_id === criteria.materialId)
    .filter((o) => !criteria.thicknessMm || o.thickness_mm === criteria.thicknessMm)
    .filter((o) => offcutFits(o, minL, minW, criteria.allowRotation ?? true))
    .sort((a, b) => a.area_m2 - b.area_m2 || a.code.localeCompare(b.code));
}

/* ------------------------------ Consommables ------------------------------ */

export type ConsumableLevel = 'rupture' | 'alerte' | 'ok';

export function consumableLevel(c: Pick<Consumable, 'quantity' | 'alert_threshold'>): ConsumableLevel {
  if (c.quantity <= 0) return 'rupture';
  if (c.quantity <= c.alert_threshold) return 'alerte';
  return 'ok';
}

export function lowConsumables<T extends Pick<Consumable, 'quantity' | 'alert_threshold'>>(
  list: readonly T[],
): T[] {
  return list.filter((c) => consumableLevel(c) !== 'ok');
}

/** Matières dont le stock disponible passe sous le minimum. */
export function lowMaterials(materials: readonly Material[], slabs: readonly Slab[]): Material[] {
  const avail = availableAreaByMaterial(slabs);
  return materials.filter(
    (m) => m.is_active && m.min_stock_m2 > 0 && (avail.get(m.id) ?? 0) < m.min_stock_m2,
  );
}

/* -------------------------------- Codes ---------------------------------- */

/**
 * Prochain code séquentiel : nextCode(['TR-00012', 'TR-00003'], 'TR', 5) → 'TR-00013'.
 * Les codes d'un autre préfixe sont ignorés.
 */
export function nextCode(existing: readonly string[], prefix: string, width = 5): string {
  let max = 0;
  const re = new RegExp(`^${escapeRe(prefix)}-(\\d+)$`);
  for (const c of existing) {
    const m = re.exec(c);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(width, '0')}`;
}

/** Plusieurs codes consécutifs. */
export function nextCodes(
  existing: readonly string[],
  prefix: string,
  count: number,
  width = 5,
): string[] {
  const out: string[] = [];
  const pool = [...existing];
  for (let i = 0; i < count; i++) {
    const c = nextCode(pool, prefix, width);
    out.push(c);
    pool.push(c);
  }
  return out;
}

/** Contenu encodé dans le QR d'une tranche (lisible par le scanner de l'app). */
export function slabQrPayload(code: string): string {
  return `ARTECH:TR:${code.trim()}`;
}

/** Extrait le code d'un contenu scanné : « ARTECH:TR:TR-00012 » ou « TR-00012 ». */
export function parseScannedCode(raw: string): string {
  const v = raw.trim();
  const m = /^ARTECH:[A-Z]+:(.+)$/i.exec(v);
  return (m ? m[1]! : v).trim().toUpperCase();
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
