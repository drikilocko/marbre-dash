import type { Expense, Invoice, PayrollRun, SupplierInvoice } from '@/domain';
import { addDays, dayOfMonth, daysBetween, endOfMonth, shiftMonth } from './dates';

/**
 * Prévision de trésorerie (par défaut 90 jours).
 * Toutes les sommes sont des entiers FCFA ; `amount` est signé (+ encaissement, − décaissement).
 */
export type CashEventSource = 'facture_client' | 'facture_fournisseur' | 'charge_recurrente' | 'paie' | 'charges_sociales';

export interface CashEvent {
  date: string;
  amount: number;
  label: string;
  source: CashEventSource;
  /** Échéance d'origine si l'événement a été reporté (retard). */
  originalDate?: string;
}

export interface ForecastPoint {
  date: string;
  inflow: number;
  outflow: number;
  balance: number;
}

export interface Forecast {
  points: ForecastPoint[];
  startBalance: number;
  endBalance: number;
  minBalance: number;
  minDate: string;
  /** Premier jour où le solde passe sous zéro (null si jamais). */
  firstNegativeDate: string | null;
  totalIn: number;
  totalOut: number;
  /** Événements pris en compte (dans l'horizon), triés par date. */
  events: CashEvent[];
}

/**
 * Projette le solde jour par jour. Les événements antérieurs à `today` sont comptés le jour
 * même (rattrapage) ; ceux au-delà de l'horizon sont ignorés.
 */
export function buildForecast({
  startBalance,
  today,
  days = 90,
  events,
}: {
  startBalance: number;
  today: string;
  days?: number;
  events: CashEvent[];
}): Forecast {
  const last = addDays(today, days - 1);
  const kept = events
    .map((e) => (e.date < today ? { ...e, date: today, originalDate: e.originalDate ?? e.date } : e))
    .filter((e) => e.date <= last && e.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);

  const byDay = new Map<string, { inflow: number; outflow: number }>();
  for (const e of kept) {
    const d = byDay.get(e.date) ?? { inflow: 0, outflow: 0 };
    if (e.amount > 0) d.inflow += e.amount;
    else d.outflow += -e.amount;
    byDay.set(e.date, d);
  }

  const points: ForecastPoint[] = [];
  let balance = startBalance;
  let minBalance = startBalance;
  let minDate = today;
  let firstNegativeDate: string | null = startBalance < 0 ? today : null;
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const flow = byDay.get(date) ?? { inflow: 0, outflow: 0 };
    balance += flow.inflow - flow.outflow;
    points.push({ date, inflow: flow.inflow, outflow: flow.outflow, balance });
    if (balance < minBalance) {
      minBalance = balance;
      minDate = date;
    }
    if (balance < 0 && !firstNegativeDate) firstNegativeDate = date;
  }
  return {
    points,
    startBalance,
    endBalance: balance,
    minBalance,
    minDate,
    firstNegativeDate,
    totalIn: kept.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0),
    totalOut: kept.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0),
    events: kept,
  };
}

/* ------------------------------ Sources d'événements ------------------------------ */

const OPEN_INVOICE = new Set(['emise', 'partiellement_payee', 'en_retard']);

/**
 * Créances clients : reste à encaisser à l'échéance. Une facture en retard est reportée
 * de `overdueDelayDays` (encaissement espéré), ou ignorée si `includeOverdue` est faux.
 */
export function receivableEvents(
  invoices: Pick<Invoice, 'number' | 'type' | 'status' | 'due_date' | 'total' | 'amount_paid'>[],
  today: string,
  { includeOverdue = true, overdueDelayDays = 7 } = {},
): CashEvent[] {
  const out: CashEvent[] = [];
  for (const inv of invoices) {
    if (inv.type === 'avoir' || !OPEN_INVOICE.has(inv.status)) continue;
    const rest = inv.total - inv.amount_paid;
    if (rest <= 0) continue;
    if (inv.due_date < today) {
      if (!includeOverdue) continue;
      out.push({
        date: addDays(today, overdueDelayDays),
        amount: rest,
        label: `Facture ${inv.number} (en retard)`,
        source: 'facture_client',
        originalDate: inv.due_date,
      });
    } else out.push({ date: inv.due_date, amount: rest, label: `Facture ${inv.number}`, source: 'facture_client' });
  }
  return out;
}

/** Dettes fournisseurs : reste à payer à l'échéance (retards payés le jour même). */
export function payableEvents(
  invoices: Pick<SupplierInvoice, 'number' | 'status' | 'due_date' | 'total' | 'amount_paid'>[],
): CashEvent[] {
  return invoices
    .filter((i) => i.status !== 'payee' && i.total - i.amount_paid > 0)
    .map((i) => ({
      date: i.due_date,
      amount: -(i.total - i.amount_paid),
      label: `Fournisseur ${i.number}`,
      source: 'facture_fournisseur' as const,
    }));
}

/**
 * Charges récurrentes : moyenne mensuelle par catégorie sur les `months` derniers mois
 * complets, reproduite chaque mois de l'horizon au jour habituel (médiane des dates).
 */
export function recurringExpenseEvents(
  expenses: Pick<Expense, 'category' | 'amount' | 'expense_date'>[],
  today: string,
  days = 90,
  { months = 3, labels = {} as Record<string, string> } = {},
): CashEvent[] {
  const currentMonth = today.slice(0, 7);
  const firstMonth = shiftMonth(currentMonth, -months);
  const window = expenses.filter((e) => {
    const m = e.expense_date.slice(0, 7);
    return m >= firstMonth && m < currentMonth;
  });
  const byCat = new Map<string, { total: number; days: number[] }>();
  for (const e of window) {
    const c = byCat.get(e.category) ?? { total: 0, days: [] };
    c.total += e.amount;
    c.days.push(Number(e.expense_date.slice(8)));
    byCat.set(e.category, c);
  }
  const last = addDays(today, days - 1);
  const out: CashEvent[] = [];
  for (const [category, { total, days: ds }] of byCat) {
    const monthly = Math.round(total / months);
    if (monthly <= 0) continue;
    const sorted = [...ds].sort((a, b) => a - b);
    const day = sorted[Math.floor(sorted.length / 2)] ?? 1;
    for (let m = currentMonth; ; m = shiftMonth(m, 1)) {
      const date = dayOfMonth(m, day);
      if (date > last) break;
      if (date < today) continue;
      out.push({ date, amount: -monthly, label: `${labels[category] ?? category} (moyenne)`, source: 'charge_recurrente' });
    }
  }
  return out;
}

/**
 * Paie : dernière paie connue reproduite chaque mois — salaires nets en fin de mois,
 * cotisations et retenues (charges patronales + brut − net) le 15 du mois suivant.
 */
export function payrollEvents(
  runs: Pick<PayrollRun, 'period' | 'total_gross' | 'total_net' | 'total_employer_charges' | 'status'>[],
  today: string,
  days = 90,
): CashEvent[] {
  const ref = [...runs].filter((r) => r.total_net > 0).sort((a, b) => b.period.localeCompare(a.period))[0];
  if (!ref) return [];
  const charges = ref.total_employer_charges + ref.total_gross - ref.total_net;
  const last = addDays(today, days - 1);
  const out: CashEvent[] = [];
  const paidThisMonth = runs.some((r) => r.period === today.slice(0, 7) && r.status === 'paye');
  for (let m = today.slice(0, 7); m <= last.slice(0, 7); m = shiftMonth(m, 1)) {
    const payDate = endOfMonth(m);
    if (payDate >= today && payDate <= last && !(paidThisMonth && m === today.slice(0, 7)))
      out.push({ date: payDate, amount: -ref.total_net, label: `Salaires ${m}`, source: 'paie' });
    const chargesDate = dayOfMonth(shiftMonth(m, 1), 15);
    if (chargesDate >= today && chargesDate <= last && charges > 0)
      out.push({ date: chargesDate, amount: -charges, label: `CNSS et IRPP ${m}`, source: 'charges_sociales' });
  }
  // Cotisations de la dernière paie déjà versée, dues le 15 du mois courant.
  const prev = shiftMonth(today.slice(0, 7), -1);
  const due = dayOfMonth(today.slice(0, 7), 15);
  if (ref.period === prev && due >= today && charges > 0 && !out.some((e) => e.date === due && e.source === 'charges_sociales'))
    out.push({ date: due, amount: -charges, label: `CNSS et IRPP ${prev}`, source: 'charges_sociales' });
  return out;
}

/** Regroupe les flux par semaine (pour l'histogramme). */
export function weeklyFlows(points: ForecastPoint[]): { week: string; inflow: number; outflow: number }[] {
  const out: { week: string; inflow: number; outflow: number }[] = [];
  points.forEach((p, i) => {
    const idx = Math.floor(i / 7);
    if (!out[idx]) out[idx] = { week: p.date, inflow: 0, outflow: 0 };
    out[idx].inflow += p.inflow;
    out[idx].outflow += p.outflow;
  });
  return out;
}

export { daysBetween };
