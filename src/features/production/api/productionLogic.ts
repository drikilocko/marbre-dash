import { OPERATION_TYPES, type EntityOf, type InputOf } from '@/domain';
import { mmToM2 } from '@/lib/format';

/**
 * Logique métier PURE de l'atelier : gamme d'opérations, avancement, pointage du temps,
 * calepinage (plan de découpe) et rendement matière.
 */

type Operation = EntityOf<'operations'>;
type Machine = EntityOf<'machines'>;
type WorkOrder = EntityOf<'work_orders'>;
export type OperationType = (typeof OPERATION_TYPES)[number];

/** Type de machine par défaut pour chaque opération (modifiable dans l'OF). */
export const MACHINE_FOR_OPERATION: Record<OperationType, Machine['type'] | null> = {
  debitage: 'pont_scie',
  decoupe: 'cnc',
  faconnage: 'chanfreineuse',
  polissage: 'polisseuse',
  finition: null,
  controle_qualite: null,
  emballage: null,
};

/** Durées prévues par défaut (minutes), ajustées au nombre de m². */
const BASE_MINUTES: Record<OperationType, number> = {
  debitage: 45,
  decoupe: 60,
  faconnage: 50,
  polissage: 40,
  finition: 30,
  controle_qualite: 15,
  emballage: 20,
};

export function defaultMachineId(type: OperationType, machines: readonly Machine[]): string | null {
  const t = MACHINE_FOR_OPERATION[type];
  if (!t) return null;
  const ok = machines.filter((m) => m.type === t && m.status === 'en_service');
  return (ok[0] ?? machines.find((m) => m.type === t))?.id ?? null;
}

/** Gamme d'opérations d'un ordre de fabrication. */
export function buildOperations(
  workOrderId: string,
  machines: readonly Machine[],
  opts: { types?: readonly OperationType[]; areaM2?: number } = {},
): InputOf<'operations'>[] {
  const types = opts.types ?? OPERATION_TYPES;
  const factor = Math.max(1, Math.sqrt(Math.max(0, opts.areaM2 ?? 0) / 4));
  return types.map((type, sequence) => ({
    work_order_id: workOrderId,
    type,
    machine_id: defaultMachineId(type, machines),
    operator_id: null,
    status: 'en_attente',
    sequence,
    planned_minutes: Math.round((BASE_MINUTES[type] * factor) / 5) * 5,
    actual_minutes: null,
    started_at: null,
    finished_at: null,
  }));
}

export type TimerState = 'a_faire' | 'en_cours' | 'en_pause' | 'termine' | 'bloque';

/** État d'une opération pour le pointage (une opération « en attente » déjà pointée est en pause). */
export function timerState(op: Pick<Operation, 'status' | 'actual_minutes'>): TimerState {
  if (op.status === 'termine') return 'termine';
  if (op.status === 'en_cours') return 'en_cours';
  if (op.status === 'bloque') return 'bloque';
  return (op.actual_minutes ?? 0) > 0 ? 'en_pause' : 'a_faire';
}

/** Minutes écoulées entre deux horodatages, minimum 1 minute. */
export function elapsedMinutes(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Math.max(1, Math.round(ms / 60_000));
}

/** Minutes cumulées affichées sur le chrono (pointé + session en cours). */
export function runningMinutes(
  op: Pick<Operation, 'actual_minutes' | 'started_at' | 'status'>,
  nowIso: string,
): number {
  const done = op.actual_minutes ?? 0;
  return op.status === 'en_cours' && op.started_at ? done + elapsedMinutes(op.started_at, nowIso) : done;
}

export function workOrderProgress(ops: readonly Pick<Operation, 'status' | 'sequence' | 'type'>[]) {
  const sorted = [...ops].sort((a, b) => a.sequence - b.sequence);
  const done = sorted.filter((o) => o.status === 'termine').length;
  const current = sorted.find((o) => o.status !== 'termine') ?? null;
  return {
    done,
    total: sorted.length,
    percent: sorted.length ? Math.round((done / sorted.length) * 100) : 0,
    current,
  };
}

/** Statut de l'OF déduit de ses opérations. */
export function deriveWorkOrderStatus(
  current: WorkOrder['status'],
  ops: readonly Pick<Operation, 'status' | 'actual_minutes'>[],
): WorkOrder['status'] {
  if (current === 'annule') return 'annule';
  if (ops.length && ops.every((o) => o.status === 'termine')) return 'termine';
  if (ops.some((o) => o.status === 'en_cours')) return 'en_cours';
  if (ops.some((o) => o.status === 'termine' || (o.actual_minutes ?? 0) > 0)) return 'en_pause';
  return current === 'termine' ? 'en_cours' : current === 'en_cours' ? 'en_pause' : current;
}

/* ------------------------------------ Calepinage ------------------------------------ */

export interface Piece {
  id: string;
  label: string;
  length_mm: number;
  width_mm: number;
  quantity: number;
  /** false : respecter le sens du veinage (pas de rotation). */
  rotatable?: boolean;
}

export interface SlabStock {
  id: string;
  code: string;
  length_mm: number;
  width_mm: number;
}

export interface Placement {
  pieceId: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlabLayout {
  slab: SlabStock;
  placements: Placement[];
  /** Chutes réutilisables (rectangles libres assez grands). */
  offcuts: Rect[];
  usedAreaM2: number;
  slabAreaM2: number;
  yieldPercent: number;
}

export interface NestingResult {
  layouts: SlabLayout[];
  unplaced: { pieceId: string; label: string; length_mm: number; width_mm: number }[];
  piecesAreaM2: number;
  slabsAreaM2: number;
  offcutsAreaM2: number;
  /** Rendement matière = surface des pièces / surface des tranches entamées. */
  yieldPercent: number;
  /** Perte (hors chutes réutilisables) en %. */
  wastePercent: number;
}

export interface NestingOptions {
  /** Trait de scie (mm) ajouté autour de chaque pièce. */
  kerf?: number;
  /** Dimension minimale d'une chute réutilisable (mm). */
  minOffcutLength?: number;
  minOffcutWidth?: number;
}

interface Shelf {
  y: number;
  h: number;
  usedW: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Calepinage simple « par étagères » (First-Fit Decreasing Height) : les pièces sont
 * rangées par hauteur décroissante en bandes horizontales ; une bande pleine ouvre une
 * nouvelle bande, une tranche pleine ouvre la tranche suivante. Rapide, prévisible et
 * conforme à la découpe au pont-scie (coupes droites de part en part).
 */
export function nestPieces(
  pieces: readonly Piece[],
  slabs: readonly SlabStock[],
  options: NestingOptions = {},
): NestingResult {
  const kerf = Math.max(0, options.kerf ?? 4);
  const minL = options.minOffcutLength ?? 300;
  const minW = options.minOffcutWidth ?? 200;

  // Une instance par pièce, orientée « couchée » (côté long à l'horizontale) si possible.
  const items = pieces.flatMap((p) =>
    Array.from({ length: Math.max(0, Math.floor(p.quantity)) }, () => {
      const canRotate = p.rotatable !== false;
      const long = Math.max(p.length_mm, p.width_mm);
      const short = Math.min(p.length_mm, p.width_mm);
      return canRotate
        ? { piece: p, w: long, h: short, canRotate }
        : { piece: p, w: p.length_mm, h: p.width_mm, canRotate };
    }),
  );
  items.sort((a, b) => b.h - a.h || b.w - a.w);

  const states = slabs.map((slab) => ({ slab, shelves: [] as Shelf[], placements: [] as Placement[] }));
  const unplaced: NestingResult['unplaced'] = [];

  const tryPlace = (w: number, h: number): { si: number; x: number; y: number } | null => {
    const W = w + kerf;
    const H = h + kerf;
    for (let si = 0; si < states.length; si++) {
      const st = states[si]!;
      const L = st.slab.length_mm + kerf;
      const SW = st.slab.width_mm + kerf;
      for (const shelf of st.shelves) {
        if (H <= shelf.h && shelf.usedW + W <= L) {
          const x = shelf.usedW;
          shelf.usedW += W;
          return { si, x, y: shelf.y };
        }
      }
      const top = st.shelves.reduce((a, s) => a + s.h, 0);
      if (top + H <= SW && W <= L) {
        st.shelves.push({ y: top, h: H, usedW: W });
        return { si, x: 0, y: top };
      }
    }
    return null;
  };

  for (const it of items) {
    let pos = tryPlace(it.w, it.h);
    let rotated = false;
    if (!pos && it.canRotate) {
      pos = tryPlace(it.h, it.w);
      rotated = Boolean(pos);
    }
    if (!pos) {
      unplaced.push({
        pieceId: it.piece.id,
        label: it.piece.label,
        length_mm: it.piece.length_mm,
        width_mm: it.piece.width_mm,
      });
      continue;
    }
    const [w, h] = rotated ? [it.h, it.w] : [it.w, it.h];
    states[pos.si]!.placements.push({
      pieceId: it.piece.id,
      label: it.piece.label,
      x: pos.x,
      y: pos.y,
      w,
      h,
      rotated: it.piece.length_mm !== it.piece.width_mm && w !== it.piece.length_mm,
    });
  }

  const layouts: SlabLayout[] = states
    .filter((st) => st.placements.length > 0)
    .map((st) => {
      const { slab } = st;
      const offcuts: Rect[] = [];
      for (const shelf of st.shelves) {
        const freeW = slab.length_mm - shelf.usedW;
        const h = Math.min(shelf.h - kerf, slab.width_mm - shelf.y);
        if (fitsOffcut(freeW, h, minL, minW)) offcuts.push({ x: shelf.usedW, y: shelf.y, w: freeW, h });
      }
      const top = st.shelves.reduce((a, s) => a + s.h, 0);
      const freeH = slab.width_mm - top;
      if (fitsOffcut(slab.length_mm, freeH, minL, minW))
        offcuts.push({ x: 0, y: top, w: slab.length_mm, h: freeH });
      const used = st.placements.reduce((a, p) => a + mmToM2(p.w, p.h), 0);
      const area = mmToM2(slab.length_mm, slab.width_mm);
      return {
        slab,
        placements: st.placements,
        offcuts,
        usedAreaM2: round2(used),
        slabAreaM2: area,
        yieldPercent: area ? round2((used / area) * 100) : 0,
      };
    });

  const piecesAreaM2 = round2(layouts.reduce((a, l) => a + l.usedAreaM2, 0));
  const slabsAreaM2 = round2(layouts.reduce((a, l) => a + l.slabAreaM2, 0));
  const offcutsAreaM2 = round2(
    layouts.reduce((a, l) => a + l.offcuts.reduce((b, o) => b + mmToM2(o.w, o.h), 0), 0),
  );
  const yieldPercent = slabsAreaM2 ? round2((piecesAreaM2 / slabsAreaM2) * 100) : 0;
  const wastePercent = slabsAreaM2
    ? round2(((slabsAreaM2 - piecesAreaM2 - offcutsAreaM2) / slabsAreaM2) * 100)
    : 0;
  return { layouts, unplaced, piecesAreaM2, slabsAreaM2, offcutsAreaM2, yieldPercent, wastePercent };
}

function fitsOffcut(a: number, b: number, minL: number, minW: number): boolean {
  if (a <= 0 || b <= 0) return false;
  const long = Math.max(a, b);
  const short = Math.min(a, b);
  return long >= minL && short >= minW;
}

/* -------------------------------------- Divers -------------------------------------- */

export function nextWorkOrderNumber(existing: readonly string[], dateIso: string): string {
  const prefix = `OF-${dateIso.slice(0, 4)}-`;
  let max = 0;
  for (const n of existing) {
    if (!n.startsWith(prefix)) continue;
    const v = Number(n.slice(prefix.length));
    if (Number.isFinite(v)) max = Math.max(max, v);
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

/** Maintenance due (date dépassée ou dans `withinDays` jours). */
export function maintenanceDue(
  machine: Pick<Machine, 'next_maintenance_date'>,
  todayIso: string,
  withinDays = 7,
): 'en_retard' | 'bientot' | null {
  const d = machine.next_maintenance_date;
  if (!d) return null;
  if (d < todayIso) return 'en_retard';
  const limit = new Date(`${todayIso}T12:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + withinDays);
  return d <= limit.toISOString().slice(0, 10) ? 'bientot' : null;
}
