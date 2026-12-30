/**
 * Calculs purs de l'« Aperçu des matières » (sans React) : ventes en m² par matière,
 * variations entre deux périodes glissantes et série de la sparkline.
 */

/** Une vente de matière : m² d'une ligne « matiere » d'un devis accepté, datée par le devis. */
export interface SaleEvent {
  materialId: string;
  /** « YYYY-MM-DD ». */
  date: string;
  m2: number;
}

/** Variation entre deux périodes. `new` : rien sur la période précédente, des ventes sur la courante. */
export type Variation = { kind: 'pct'; value: number } | { kind: 'new' } | { kind: 'none' };

interface QuoteLike {
  id: string;
  status: string;
  issue_date: string;
}

interface QuoteLineLike {
  quote_id: string;
  kind: string;
  material_id: string | null;
  quantity: number;
  unit: string;
}

const DAY_MS = 86_400_000;

/** Nombre de jours entre deux dates « YYYY-MM-DD » (b − a). */
export function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a.slice(0, 10)}T12:00:00Z`);
  const tb = Date.parse(`${b.slice(0, 10)}T12:00:00Z`);
  return Math.round((tb - ta) / DAY_MS);
}

/** Décale une date « YYYY-MM-DD » de `days` jours. */
export function shiftDate(iso: string, days: number): string {
  return new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** Lignes matière (m²) des devis acceptés → événements de vente. */
export function collectSales(
  lines: readonly QuoteLineLike[],
  quotes: readonly QuoteLike[],
): SaleEvent[] {
  const accepted = new Map<string, string>();
  for (const q of quotes) if (q.status === 'accepte') accepted.set(q.id, q.issue_date);
  const out: SaleEvent[] = [];
  for (const l of lines) {
    if (l.kind !== 'matiere' || l.unit !== 'm2' || !l.material_id) continue;
    const date = accepted.get(l.quote_id);
    if (!date || !(l.quantity > 0)) continue;
    out.push({ materialId: l.material_id, date: date.slice(0, 10), m2: l.quantity });
  }
  return out;
}

/**
 * Somme des m² vendus dans la fenêtre `]today − (offset + days) ; today − offset]`.
 * `offset = 0` : les `days` derniers jours (aujourd'hui inclus).
 */
export function sumWindow(
  events: readonly SaleEvent[],
  today: string,
  days: number,
  offset = 0,
): number {
  let total = 0;
  for (const e of events) {
    const age = daysBetween(e.date, today);
    if (age >= offset && age < offset + days) total += e.m2;
  }
  return round2(total);
}

/** Variation en % de `current` par rapport à `previous`. */
export function variation(current: number, previous: number): Variation {
  if (previous > 0) return { kind: 'pct', value: ((current - previous) / previous) * 100 };
  if (current > 0) return { kind: 'new' };
  return { kind: 'none' };
}

/** Variation des `days` derniers jours par rapport aux `days` jours précédents. */
export function periodVariation(
  events: readonly SaleEvent[],
  today: string,
  days: number,
): Variation {
  return variation(sumWindow(events, today, days), sumWindow(events, today, days, days));
}

/** Valeur de tri d'une variation : « nouveau » en tête, « aucune » en queue. */
export function variationSortValue(v: Variation): number {
  if (v.kind === 'pct') return v.value;
  return v.kind === 'new' ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
}

/**
 * Série de la sparkline : pour chacun des `days` derniers jours (du plus ancien à aujourd'hui),
 * m² vendus sur les 7 jours glissants se terminant ce jour-là (courbe lissée).
 */
export function salesSeries(
  events: readonly SaleEvent[],
  today: string,
  days = 30,
  window = 7,
): number[] {
  const daily = new Array<number>(days + window - 1).fill(0);
  for (const e of events) {
    const age = daysBetween(e.date, today);
    if (age >= 0 && age < daily.length) daily[daily.length - 1 - age]! += e.m2;
  }
  const series: number[] = [];
  for (let i = window - 1; i < daily.length; i++) {
    let s = 0;
    for (let k = i - window + 1; k <= i; k++) s += daily[k]!;
    series.push(round2(s));
  }
  return series;
}

/** Regroupe les événements par matière. */
export function groupByMaterial(events: readonly SaleEvent[]): Map<string, SaleEvent[]> {
  const map = new Map<string, SaleEvent[]>();
  for (const e of events) {
    const list = map.get(e.materialId);
    if (list) list.push(e);
    else map.set(e.materialId, [e]);
  }
  return map;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
