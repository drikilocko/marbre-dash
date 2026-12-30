import type {
  Attendance,
  Installation,
  Invoice,
  Offcut,
  Operation,
  PayrollRun,
  Project,
  Quote,
  QuoteLine,
  Slab,
} from '@/domain';
import type { DateRange } from '@/lib/period';

/**
 * Indicateurs d'analyse (fonctions pures, testées).
 * Les taux sont en %, les montants en entiers FCFA, les surfaces en m².
 */

const DAY_MS = 86_400_000;
const inRange = (d: string | null | undefined, r: DateRange | null) =>
  !!d && (!r || (d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to));
const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
const pct = (num: number, den: number) => (den > 0 ? (num / den) * 100 : null);
const round2 = (v: number) => Math.round(v * 100) / 100;

/* ------------------------------ Rendement matière ------------------------------ */

export interface MaterialYield {
  /** Surface des tranches entamées (en découpe, vendues, rebut). */
  consumedM2: number;
  /** Chutes réutilisables issues de ces tranches. */
  offcutM2: number;
  /** Tranches mises au rebut. */
  scrapM2: number;
  /** (chutes + rebut) / consommé. */
  wasteRate: number | null;
  /** 100 − taux de chute. */
  yieldRate: number | null;
  /** Part des chutes réutilisables qui ont été réemployées. */
  offcutReuseRate: number | null;
}

export function materialYield(
  slabs: Pick<Slab, 'id' | 'status' | 'area_m2' | 'material_id'>[],
  offcuts: Pick<Offcut, 'slab_id' | 'area_m2' | 'status'>[],
  materialId?: string | null,
): MaterialYield {
  const consumed = slabs.filter(
    (s) => ['en_decoupe', 'vendue', 'rebut'].includes(s.status) && (!materialId || s.material_id === materialId),
  );
  const ids = new Set(consumed.map((s) => s.id));
  const consumedM2 = consumed.reduce((s, x) => s + x.area_m2, 0);
  const scrapM2 = consumed.filter((s) => s.status === 'rebut').reduce((s, x) => s + x.area_m2, 0);
  const fromConsumed = offcuts.filter((o) => o.slab_id && ids.has(o.slab_id));
  const offcutM2 = fromConsumed.reduce((s, o) => s + o.area_m2, 0);
  const reused = fromConsumed.filter((o) => o.status === 'utilisee').reduce((s, o) => s + o.area_m2, 0);
  const waste = pct(offcutM2 + scrapM2, consumedM2);
  return {
    consumedM2: round2(consumedM2),
    offcutM2: round2(offcutM2),
    scrapM2: round2(scrapM2),
    wasteRate: waste,
    yieldRate: waste === null ? null : 100 - waste,
    offcutReuseRate: pct(reused, offcutM2),
  };
}

/* ------------------------------ Commercial ------------------------------ */

/** Taux de transformation : devis acceptés / devis décidés ou envoyés sur la période. */
export function quoteConversion(
  quotes: Pick<Quote, 'status' | 'issue_date' | 'total'>[],
  range: DateRange | null,
): { sent: number; accepted: number; refused: number; rate: number | null; acceptedAmount: number } {
  const list = quotes.filter((q) => q.status !== 'brouillon' && inRange(q.issue_date, range));
  const accepted = list.filter((q) => q.status === 'accepte');
  return {
    sent: list.length,
    accepted: accepted.length,
    refused: list.filter((q) => q.status === 'refuse').length,
    rate: pct(accepted.length, list.length),
    acceptedAmount: accepted.reduce((s, q) => s + q.total, 0),
  };
}

/** Délai devis → pose : de la date du devis à la date de la (première) pose terminée. */
export function quoteToInstallDelay(
  projects: Pick<Project, 'id' | 'quote_id'>[],
  quotes: Pick<Quote, 'id' | 'issue_date'>[],
  installations: Pick<Installation, 'project_id' | 'scheduled_date' | 'status'>[],
  range: DateRange | null,
): { count: number; average: number | null; median: number | null; samples: number[] } {
  const quoteDate = new Map(quotes.map((q) => [q.id, q.issue_date]));
  const firstPose = new Map<string, string>();
  for (const i of installations) {
    if (i.status !== 'terminee') continue;
    const prev = firstPose.get(i.project_id);
    if (!prev || i.scheduled_date < prev) firstPose.set(i.project_id, i.scheduled_date);
  }
  const samples: number[] = [];
  for (const p of projects) {
    const q = p.quote_id ? quoteDate.get(p.quote_id) : undefined;
    const pose = firstPose.get(p.id);
    if (!q || !pose || !inRange(pose, range)) continue;
    const d = days(q, pose);
    if (d >= 0) samples.push(d);
  }
  samples.sort((a, b) => a - b);
  const n = samples.length;
  const median = n ? (n % 2 ? samples[(n - 1) / 2]! : (samples[n / 2 - 1]! + samples[n / 2]!) / 2) : null;
  return { count: n, average: n ? samples.reduce((s, v) => s + v, 0) / n : null, median, samples };
}

export interface RankRow {
  key: string;
  label: string;
  value: number;
  /** Quantité secondaire (m², nombre de factures…). */
  quantity: number;
  share: number | null;
}

function rank(map: Map<string, { value: number; quantity: number }>, labelOf: (k: string) => string, limit: number): RankRow[] {
  const total = [...map.values()].reduce((s, v) => s + v.value, 0);
  return [...map.entries()]
    .map(([key, v]) => ({ key, label: labelOf(key), value: v.value, quantity: round2(v.quantity), share: pct(v.value, total) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

/** Top clients par CA facturé HT (avoirs déduits, brouillons et annulées exclus). */
export function topClients(
  invoices: Pick<Invoice, 'client_id' | 'type' | 'status' | 'issue_date' | 'subtotal'>[],
  range: DateRange | null,
  labelOf: (id: string) => string,
  limit = 10,
): RankRow[] {
  const map = new Map<string, { value: number; quantity: number }>();
  for (const i of invoices) {
    if (i.status === 'brouillon' || i.status === 'annulee' || !inRange(i.issue_date, range)) continue;
    const r = map.get(i.client_id) ?? { value: 0, quantity: 0 };
    r.value += i.type === 'avoir' ? -Math.abs(i.subtotal) : i.subtotal;
    r.quantity += i.type === 'avoir' ? 0 : 1;
    map.set(i.client_id, r);
  }
  return rank(map, labelOf, limit);
}

/** Top matières : montant HT et m² vendus sur les devis acceptés. */
export function topMaterials(
  quotes: Pick<Quote, 'id' | 'status' | 'issue_date'>[],
  lines: Pick<QuoteLine, 'quote_id' | 'material_id' | 'quantity' | 'unit' | 'total'>[],
  range: DateRange | null,
  labelOf: (id: string) => string,
  limit = 10,
): RankRow[] {
  const accepted = new Set(quotes.filter((q) => q.status === 'accepte' && inRange(q.issue_date, range)).map((q) => q.id));
  const map = new Map<string, { value: number; quantity: number }>();
  for (const l of lines) {
    if (!l.material_id || !accepted.has(l.quote_id)) continue;
    const r = map.get(l.material_id) ?? { value: 0, quantity: 0 };
    r.value += l.total;
    if (l.unit === 'm2') r.quantity += l.quantity;
    map.set(l.material_id, r);
  }
  return rank(map, labelOf, limit);
}

/* ------------------------------ RH ------------------------------ */

const WORKED = new Set(['present', 'retard', 'mission']);

/** Absentéisme = jours d'absence / jours théoriques (présent, retard, absent, mission). */
export function absenteeism(
  attendances: Pick<Attendance, 'work_date' | 'status' | 'employee_id' | 'late_minutes'>[],
  range: DateRange | null,
  employeeId?: string | null,
): { expected: number; absent: number; late: number; rate: number | null; monthly: { month: string; rate: number | null }[] } {
  const list = attendances.filter(
    (a) => inRange(a.work_date, range) && (!employeeId || a.employee_id === employeeId) && (WORKED.has(a.status) || a.status === 'absent'),
  );
  const absent = list.filter((a) => a.status === 'absent').length;
  const byMonth = new Map<string, { expected: number; absent: number }>();
  for (const a of list) {
    const m = a.work_date.slice(0, 7);
    const r = byMonth.get(m) ?? { expected: 0, absent: 0 };
    r.expected += 1;
    if (a.status === 'absent') r.absent += 1;
    byMonth.set(m, r);
  }
  return {
    expected: list.length,
    absent,
    late: list.filter((a) => a.status === 'retard').length,
    rate: pct(absent, list.length),
    monthly: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, r]) => ({ month, rate: pct(r.absent, r.expected) })),
  };
}

/** Masse salariale (brut + charges patronales) rapportée au CA HT de la période. */
export function payrollToRevenue(
  runs: Pick<PayrollRun, 'period' | 'total_gross' | 'total_employer_charges'>[],
  revenue: number,
  range: DateRange | null,
): { payroll: number; revenue: number; rate: number | null } {
  const payroll = runs.filter((r) => inRange(`${r.period}-15`, range)).reduce((s, r) => s + r.total_gross + r.total_employer_charges, 0);
  return { payroll, revenue, rate: pct(payroll, revenue) };
}

/** CA facturé HT d'une période (avoirs déduits). */
export function invoicedRevenue(
  invoices: Pick<Invoice, 'type' | 'status' | 'issue_date' | 'subtotal'>[],
  range: DateRange | null,
): number {
  return invoices
    .filter((i) => i.status !== 'brouillon' && i.status !== 'annulee' && inRange(i.issue_date, range))
    .reduce((s, i) => s + (i.type === 'avoir' ? -Math.abs(i.subtotal) : i.subtotal), 0);
}

/* ------------------------------ Atelier ------------------------------ */

export interface ProductivityRow {
  key: string;
  label: string;
  operations: number;
  plannedMinutes: number;
  actualMinutes: number;
  /** Temps prévu / temps réel (100 % = conforme, > 100 % = plus rapide). */
  efficiency: number | null;
}

/** Productivité par opérateur ou par machine (opérations terminées). */
export function productivity(
  operations: Pick<Operation, 'operator_id' | 'machine_id' | 'status' | 'planned_minutes' | 'actual_minutes' | 'finished_at'>[],
  by: 'operator' | 'machine',
  range: DateRange | null,
  labelOf: (id: string) => string,
): ProductivityRow[] {
  const map = new Map<string, ProductivityRow>();
  for (const o of operations) {
    const key = by === 'operator' ? o.operator_id : o.machine_id;
    if (!key || o.status !== 'termine' || o.actual_minutes === null) continue;
    if (range && o.finished_at && !inRange(o.finished_at, range)) continue;
    const r = map.get(key) ?? { key, label: labelOf(key), operations: 0, plannedMinutes: 0, actualMinutes: 0, efficiency: null };
    r.operations += 1;
    r.plannedMinutes += o.planned_minutes;
    r.actualMinutes += o.actual_minutes;
    map.set(key, r);
  }
  return [...map.values()]
    .map((r) => ({ ...r, efficiency: pct(r.plannedMinutes, r.actualMinutes) }))
    .sort((a, b) => (b.efficiency ?? 0) - (a.efficiency ?? 0));
}
