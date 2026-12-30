import { todayIso } from './format';

/** Périodes du sélecteur global (barre supérieure). */
export const PERIODS = ['today', 'week', 'month', 'quarter', 'year', '12m'] as const;
export type PeriodKey = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<PeriodKey, string> = {
  today: "Aujourd'hui",
  week: 'Cette semaine',
  month: 'Ce mois',
  quarter: 'Ce trimestre',
  year: 'Cette année',
  '12m': '12 derniers mois',
};

export interface DateRange {
  /** Inclus, YYYY-MM-DD */
  from: string;
  /** Inclus, YYYY-MM-DD */
  to: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Bornes d'une période (et de la période précédente de même durée, pour les variations). */
export function periodRange(
  key: PeriodKey,
  now: Date = new Date(),
): { current: DateRange; previous: DateRange } {
  const today = new Date(`${todayIso(now)}T00:00:00Z`);
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  let from: Date;
  let to: Date = today;
  let prevFrom: Date;
  let prevTo: Date;
  switch (key) {
    case 'today':
      from = today;
      prevFrom = prevTo = new Date(today.getTime() - 86_400_000);
      break;
    case 'week': {
      const dow = (today.getUTCDay() + 6) % 7; // lundi = 0
      from = new Date(today.getTime() - dow * 86_400_000);
      to = new Date(from.getTime() + 6 * 86_400_000);
      prevFrom = new Date(from.getTime() - 7 * 86_400_000);
      prevTo = new Date(from.getTime() - 86_400_000);
      break;
    }
    case 'month':
      from = new Date(Date.UTC(y, m, 1));
      to = new Date(Date.UTC(y, m + 1, 0));
      prevFrom = new Date(Date.UTC(y, m - 1, 1));
      prevTo = new Date(Date.UTC(y, m, 0));
      break;
    case 'quarter': {
      const q = Math.floor(m / 3) * 3;
      from = new Date(Date.UTC(y, q, 1));
      to = new Date(Date.UTC(y, q + 3, 0));
      prevFrom = new Date(Date.UTC(y, q - 3, 1));
      prevTo = new Date(Date.UTC(y, q, 0));
      break;
    }
    case 'year':
      from = new Date(Date.UTC(y, 0, 1));
      to = new Date(Date.UTC(y, 11, 31));
      prevFrom = new Date(Date.UTC(y - 1, 0, 1));
      prevTo = new Date(Date.UTC(y - 1, 11, 31));
      break;
    case '12m':
      from = new Date(Date.UTC(y, m - 11, 1));
      to = new Date(Date.UTC(y, m + 1, 0));
      prevFrom = new Date(Date.UTC(y, m - 23, 1));
      prevTo = new Date(Date.UTC(y, m - 11, 0));
      break;
  }
  return {
    current: { from: iso(from), to: iso(to) },
    previous: { from: iso(prevFrom), to: iso(prevTo) },
  };
}

export function inRange(date: string | null | undefined, range: DateRange): boolean {
  if (!date) return false;
  const d = date.slice(0, 10);
  return d >= range.from && d <= range.to;
}

/** Variation en % entre deux valeurs (null si base nulle). */
export function variation(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Les N derniers mois « YYYY-MM », du plus ancien au plus récent. */
export function lastMonths(n: number, now: Date = new Date()): string[] {
  const today = new Date(`${todayIso(now)}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}
