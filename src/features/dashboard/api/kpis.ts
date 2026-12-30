/**
 * Calculs purs du tableau de bord (aucun accès aux données, aucun React).
 * Toutes les fonctions reçoivent les lignes déjà chargées depuis les repositories,
 * ce qui les rend testables (voir kpis.test.ts) et identiques en local et sur Supabase.
 *
 * Conventions : montants en entiers FCFA, dates métier « YYYY-MM-DD », mois « YYYY-MM ».
 */
import type {
  Attendance,
  Consumable,
  Installation,
  Invoice,
  Lead,
  Leave,
  Material,
  Order,
  Payment,
  Quote,
  QuoteLine,
  Slab,
} from '@/domain';
import { MATERIAL_FAMILY_LABELS } from '@/domain';
import { variation, type DateRange } from '@/lib/period';

/* ---------------------------------- Dates ---------------------------------- */

/** Dernier jour du mois « YYYY-MM » → « YYYY-MM-DD ». */
export function monthEnd(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** Ajoute (ou retire) des jours à une date « YYYY-MM-DD ». */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Date(d.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** Nombre de jours entiers entre deux dates « YYYY-MM-DD » (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000,
  );
}

const monthOf = (date: string | null | undefined) => (date ? date.slice(0, 7) : '');
const dayOf = (date: string | null | undefined) => (date ? date.slice(0, 10) : '');

/** Somme d'une valeur par mois, dans l'ordre de `months`. */
function sumByMonth<T>(
  rows: readonly T[],
  months: readonly string[],
  dateOf: (r: T) => string | null | undefined,
  valueOf: (r: T) => number,
): number[] {
  const index = new Map(months.map((m, i) => [m, i]));
  const out = months.map(() => 0);
  for (const r of rows) {
    const i = index.get(monthOf(dateOf(r)));
    if (i !== undefined) out[i]! += valueOf(r);
  }
  return out;
}

/** Variation en % entre les deux derniers points d'une série. */
export function lastDelta(series: readonly number[]): number | null {
  if (series.length < 2) return null;
  return variation(series[series.length - 1]!, series[series.length - 2]!);
}

/* -------------------------------- Ventes -------------------------------- */

/** Facture comptée dans le CA : ni brouillon, ni annulée, ni avoir. */
export function isBilled(inv: Pick<Invoice, 'type' | 'status'>): boolean {
  return inv.type !== 'avoir' && inv.status !== 'annulee' && inv.status !== 'brouillon';
}

/** CA facturé HT par mois (même règle que le bandeau défilant). */
export function revenueByMonth(invoices: readonly Invoice[], months: readonly string[]): number[] {
  return sumByMonth(
    invoices.filter(isBilled),
    months,
    (i) => i.issue_date,
    (i) => i.subtotal,
  );
}

/** Encaissements par mois. */
export function cashInByMonth(payments: readonly Payment[], months: readonly string[]): number[] {
  return sumByMonth(
    payments,
    months,
    (p) => p.paid_at,
    (p) => p.amount,
  );
}

/** Reste à payer d'une facture (jamais négatif). */
export function remainingDue(inv: Pick<Invoice, 'total' | 'amount_paid'>): number {
  return Math.max(0, inv.total - inv.amount_paid);
}

/** Créances clients à date (instantané, d'après `amount_paid`). */
export function receivablesNow(invoices: readonly Invoice[]): number {
  return invoices
    .filter((i) => isBilled(i) && i.status !== 'payee')
    .reduce((s, i) => s + remainingDue(i), 0);
}

/**
 * Créances à la fin de chaque mois : factures émises avant la date, moins les encaissements
 * reçus avant la date. Sans accès aux paiements, on se rabat sur `amount_paid`.
 * Le dernier point est l'instantané actuel (cohérent avec la valeur affichée).
 */
export function receivablesSeries(
  invoices: readonly Invoice[],
  payments: readonly Payment[] | null,
  months: readonly string[],
): number[] {
  const billed = invoices.filter(isBilled);
  const byInvoice = new Map<string, Payment[]>();
  for (const p of payments ?? []) {
    if (!p.invoice_id) continue;
    const list = byInvoice.get(p.invoice_id) ?? [];
    list.push(p);
    byInvoice.set(p.invoice_id, list);
  }
  const series = months.map((m) => {
    const end = monthEnd(m);
    let total = 0;
    for (const inv of billed) {
      if (dayOf(inv.issue_date) > end) continue;
      const paid = payments
        ? (byInvoice.get(inv.id) ?? [])
            .filter((p) => dayOf(p.paid_at) <= end)
            .reduce((s, p) => s + p.amount, 0)
        : inv.amount_paid;
      total += Math.max(0, inv.total - paid);
    }
    return total;
  });
  if (series.length) series[series.length - 1] = receivablesNow(invoices);
  return series;
}

export const OPEN_ORDER_STATUSES = ['confirmee', 'en_production', 'prete'] as const;
const isOpenOrder = (o: Pick<Order, 'status'>) =>
  (OPEN_ORDER_STATUSES as readonly string[]).includes(o.status);

/** Carnet de commandes : commandes confirmées non encore livrées. */
export function orderBacklogNow(orders: readonly Order[]): number {
  return orders.filter(isOpenOrder).reduce((s, o) => s + o.total, 0);
}

/**
 * Carnet à la fin de chaque mois (estimation) : commandes passées avant la date et non clôturées
 * à cette date. Une commande livrée ou posée est réputée close à sa date prévue.
 */
export function orderBacklogSeries(orders: readonly Order[], months: readonly string[]): number[] {
  const series = months.map((m) => {
    const end = monthEnd(m);
    return orders
      .filter((o) => {
        if (o.status === 'annulee' || dayOf(o.order_date) > end) return false;
        if (isOpenOrder(o)) return true;
        return dayOf(o.expected_date ?? o.order_date) > end;
      })
      .reduce((s, o) => s + o.total, 0);
  });
  if (series.length) series[series.length - 1] = orderBacklogNow(orders);
  return series;
}

/** Montant HT net d'un devis (après remise). */
export const quoteNet = (q: Pick<Quote, 'subtotal' | 'discount'>) => q.subtotal - q.discount;

/** Marge brute des devis acceptés par mois (HT net − coût de revient). Réservé à `costs.view`. */
export function grossMarginByMonth(quotes: readonly Quote[], months: readonly string[]) {
  const accepted = quotes.filter((q) => q.status === 'accepte');
  const margin = sumByMonth(
    accepted,
    months,
    (q) => q.issue_date,
    (q) => quoteNet(q) - q.cost_total,
  );
  const sales = sumByMonth(accepted, months, (q) => q.issue_date, quoteNet);
  const rate = sales.map((s, i) => (s ? (margin[i]! / s) * 100 : null));
  return { margin, sales, rate };
}

/* -------------------------------- Stock -------------------------------- */

export const IN_STOCK_SLAB_STATUSES = ['disponible', 'reservee', 'en_decoupe'] as const;

/**
 * La tranche était-elle dans l'ensemble `statuses` à la date `end` ?
 * Reçue avant la date et soit encore dans cet état, soit sortie après la date
 * (date de sortie = dernière modification de la fiche).
 */
function slabWasIn(slab: Slab, statuses: readonly string[], end: string): boolean {
  const received = dayOf(slab.received_at ?? slab.created_at);
  if (received > end) return false;
  if (statuses.includes(slab.status)) return true;
  return dayOf(slab.updated_at) > end;
}

/** Surface disponible (m²) aujourd'hui et en fin de chaque mois. */
export function availableSlabsSeries(slabs: readonly Slab[], months: readonly string[]) {
  const now = slabs.filter((s) => s.status === 'disponible');
  const series = months.map((m) => {
    const end = monthEnd(m);
    return round2(
      slabs.filter((s) => slabWasIn(s, ['disponible'], end)).reduce((t, s) => t + s.area_m2, 0),
    );
  });
  const area = round2(now.reduce((t, s) => t + s.area_m2, 0));
  if (series.length) series[series.length - 1] = area;
  return { area, count: now.length, series };
}

/** Valeur du stock (tranches en stock au coût + consommables). Réservé à `costs.view`. */
export function stockValueSeries(
  slabs: readonly Slab[],
  consumables: readonly Consumable[],
  months: readonly string[],
) {
  const consumablesValue = consumables.reduce(
    (s, c) => s + Math.round(c.quantity * c.unit_cost),
    0,
  );
  const inStock = (s: Slab) => (IN_STOCK_SLAB_STATUSES as readonly string[]).includes(s.status);
  const value = slabs.filter(inStock).reduce((s, x) => s + x.unit_cost, 0) + consumablesValue;
  const series = months.map((m) => {
    const end = monthEnd(m);
    return (
      slabs
        .filter((s) => slabWasIn(s, IN_STOCK_SLAB_STATUSES, end))
        .reduce((t, s) => t + s.unit_cost, 0) + consumablesValue
    );
  });
  if (series.length) series[series.length - 1] = value;
  return { value, series };
}

/** Consommables sous le seuil d'alerte. */
export function lowStockConsumables(consumables: readonly Consumable[]): Consumable[] {
  return consumables
    .filter((c) => c.alert_threshold > 0 && c.quantity <= c.alert_threshold)
    .sort((a, b) => a.quantity / a.alert_threshold - b.quantity / b.alert_threshold);
}

/** Matières dont la surface disponible est sous le stock minimum. */
export function lowStockMaterials(materials: readonly Material[], slabs: readonly Slab[]) {
  const area = new Map<string, number>();
  for (const s of slabs)
    if (s.status === 'disponible')
      area.set(s.material_id, (area.get(s.material_id) ?? 0) + s.area_m2);
  return materials
    .filter((m) => m.is_active && m.min_stock_m2 > 0)
    .map((m) => ({ material: m, available: round2(area.get(m.id) ?? 0) }))
    .filter((x) => x.available < x.material.min_stock_m2)
    .sort((a, b) => a.available / a.material.min_stock_m2 - b.available / b.material.min_stock_m2);
}

/* ---------------------------------- RH ---------------------------------- */

const PRESENT = ['present', 'retard'];

/**
 * Présents par jour sur les `days` dernières journées pointées (jusqu'à aujourd'hui inclus).
 * `today` vaut 0 si personne n'a encore pointé aujourd'hui.
 */
export function presenceSeries(attendances: readonly Attendance[], today: string, days = 12) {
  const byDay = new Map<string, number>();
  for (const a of attendances) {
    const d = dayOf(a.work_date);
    if (d > today) continue;
    if (!byDay.has(d)) byDay.set(d, 0);
    if (PRESENT.includes(a.status)) byDay.set(d, byDay.get(d)! + 1);
  }
  const dates = [...byDay.keys()].sort().slice(-days);
  return {
    today: byDay.get(today) ?? 0,
    dates,
    series: dates.map((d) => byDay.get(d)!),
  };
}

/** Demandes de congé en attente, les plus proches d'abord. */
export function pendingLeaves(leaves: readonly Leave[]): Leave[] {
  return leaves
    .filter((l) => l.status === 'en_attente')
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}

/* ---------------------------- Listes d'action ---------------------------- */

/** Devis envoyés depuis au moins `minAgeDays` jours, sans réponse : à relancer. */
export function quotesToFollowUp(quotes: readonly Quote[], today: string, minAgeDays = 7) {
  return quotes
    .filter((q) => q.status === 'envoye' && daysBetween(dayOf(q.issue_date), today) >= minAgeDays)
    .map((q) => ({ quote: q, age: daysBetween(dayOf(q.issue_date), today) }))
    .sort((a, b) => b.age - a.age);
}

/** Factures échues non soldées, les plus anciennes d'abord. */
export function overdueInvoices(invoices: readonly Invoice[], today: string) {
  return invoices
    .filter(
      (i) =>
        isBilled(i) && i.status !== 'payee' && dayOf(i.due_date) < today && remainingDue(i) > 0,
    )
    .map((i) => ({
      invoice: i,
      daysLate: daysBetween(dayOf(i.due_date), today),
      due: remainingDue(i),
    }))
    .sort((a, b) => b.daysLate - a.daysLate);
}

/** Poses programmées sur la période (hors reportées), dans l'ordre chronologique. */
export function installationsIn(installations: readonly Installation[], range: DateRange) {
  return installations
    .filter((i) => {
      const d = dayOf(i.scheduled_date);
      return i.status !== 'reportee' && d >= range.from && d <= range.to;
    })
    .sort(
      (a, b) =>
        a.scheduled_date.localeCompare(b.scheduled_date) ||
        (a.start_time ?? '').localeCompare(b.start_time ?? ''),
    );
}

/* ------------------------------ Analyses ------------------------------ */

export interface FunnelStep {
  id: 'leads' | 'quotes' | 'orders' | 'invoiced';
  label: string;
  count: number;
  amount: number;
}

/**
 * Entonnoir commercial sur la période : prospects → devis → commandes → facturé.
 * Une étape vaut `null` en entrée si le rôle ne peut pas la voir ; elle est alors omise.
 */
export function salesFunnel(
  input: {
    leads: readonly Lead[] | null;
    quotes: readonly Quote[] | null;
    orders: readonly Order[] | null;
    invoices: readonly Invoice[] | null;
  },
  range: DateRange,
): FunnelStep[] {
  const inR = (d: string | null | undefined) => {
    const x = dayOf(d);
    return x >= range.from && x <= range.to;
  };
  const steps: FunnelStep[] = [];
  if (input.leads) {
    const rows = input.leads.filter((l) => inR(l.created_at));
    steps.push({
      id: 'leads',
      label: 'Prospects',
      count: rows.length,
      amount: rows.reduce((s, l) => s + l.estimated_amount, 0),
    });
  }
  if (input.quotes) {
    const rows = input.quotes.filter((q) => q.status !== 'brouillon' && inR(q.issue_date));
    steps.push({
      id: 'quotes',
      label: 'Devis envoyés',
      count: rows.length,
      amount: rows.reduce((s, q) => s + quoteNet(q), 0),
    });
  }
  if (input.orders) {
    const rows = input.orders.filter((o) => o.status !== 'annulee' && inR(o.order_date));
    steps.push({
      id: 'orders',
      label: 'Commandes',
      count: rows.length,
      amount: rows.reduce((s, o) => s + o.total, 0),
    });
  }
  if (input.invoices) {
    const rows = input.invoices.filter((i) => isBilled(i) && inR(i.issue_date));
    const ids = new Set(rows.map((i) => i.order_id ?? i.id));
    steps.push({
      id: 'invoiced',
      label: 'Facturé',
      count: ids.size,
      amount: rows.reduce((s, i) => s + i.subtotal, 0),
    });
  }
  return steps;
}

export interface MixSlice {
  key: string;
  label: string;
  amount: number;
  share: number;
}

/**
 * Ventes de matière (lignes « matiere » des devis acceptés sur la période) par famille.
 * Sans accès au catalogue, toutes les lignes sont regroupées sous « Matière ».
 */
export function salesByFamily(
  quotes: readonly Quote[],
  lines: readonly QuoteLine[],
  materials: readonly Material[] | null,
  range: DateRange,
): MixSlice[] {
  const accepted = new Set(
    quotes
      .filter(
        (q) =>
          q.status === 'accepte' &&
          dayOf(q.issue_date) >= range.from &&
          dayOf(q.issue_date) <= range.to,
      )
      .map((q) => q.id),
  );
  const family = new Map((materials ?? []).map((m) => [m.id, m.family]));
  const totals = new Map<string, number>();
  for (const l of lines) {
    if (l.kind !== 'matiere' || !accepted.has(l.quote_id)) continue;
    const key = (l.material_id && family.get(l.material_id)) || 'autre';
    totals.set(key, (totals.get(key) ?? 0) + l.total);
  }
  const sum = [...totals.values()].reduce((s, v) => s + v, 0);
  return [...totals.entries()]
    .map(([key, amount]) => ({
      key,
      label:
        key === 'autre'
          ? materials
            ? 'Autres'
            : 'Matière'
          : (MATERIAL_FAMILY_LABELS[key as keyof typeof MATERIAL_FAMILY_LABELS] ?? key),
      amount,
      share: sum ? (amount / sum) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Objectif mensuel de CA : valeur paramétrée si elle existe (`sales.monthly_target`),
 * sinon moyenne des mois écoulés (hors mois en cours) majorée de 10 %, arrondie à 100 000 FCFA.
 */
export function monthlyTarget(series: readonly number[], configured?: unknown): number {
  if (typeof configured === 'number' && configured > 0) return Math.round(configured);
  if (configured && typeof configured === 'object' && 'amount' in configured) {
    const amount = (configured as { amount: unknown }).amount;
    if (typeof amount === 'number' && amount > 0) return Math.round(amount);
  }
  const past = series.slice(0, -1).filter((v) => v > 0);
  if (!past.length) return 0;
  const avg = past.reduce((s, v) => s + v, 0) / past.length;
  return Math.round((avg * 1.1) / 100_000) * 100_000;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
