import type {
  Expense,
  Invoice,
  PayrollRun,
  Project,
  Quote,
  QuoteLine,
  SupplierInvoice,
} from '@/domain';
import type { DateRange } from '@/lib/period';

const inRange = (d: string | null | undefined, r: DateRange) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;

export interface PnlLine {
  key: string;
  label: string;
  amount: number;
  /** Détail (ex. par catégorie de dépense). */
  details?: { label: string; amount: number }[];
}

export interface Pnl {
  revenue: number;
  purchases: number;
  externalCharges: number;
  personnel: number;
  taxes: number;
  grossMargin: number;
  valueAdded: number;
  result: number;
  resultRate: number | null;
  lines: PnlLine[];
}

/**
 * Compte de résultat simplifié (indicatif, HT) sur une période :
 * CA facturé − achats − charges externes − impôts et taxes − charges de personnel.
 * Les avoirs viennent en déduction du CA ; les factures brouillon ou annulées sont exclues.
 */
export function computePnl(
  data: {
    invoices: Pick<Invoice, 'type' | 'status' | 'issue_date' | 'subtotal'>[];
    supplierInvoices: Pick<SupplierInvoice, 'issue_date' | 'total'>[];
    expenses: Pick<Expense, 'category' | 'amount' | 'expense_date'>[];
    payrollRuns: Pick<PayrollRun, 'period' | 'total_gross' | 'total_employer_charges'>[];
  },
  range: DateRange,
  categoryLabels: Record<string, string> = {},
  /** TVA des achats fournisseurs (taux %) : les factures fournisseurs sont saisies TTC. */
  purchaseVatRate = 18,
): Pnl {
  const revenue = data.invoices
    .filter((i) => i.status !== 'brouillon' && i.status !== 'annulee' && inRange(i.issue_date, range))
    .reduce((s, i) => s + (i.type === 'avoir' ? -Math.abs(i.subtotal) : i.subtotal), 0);
  const purchases = Math.round(
    data.supplierInvoices
      .filter((i) => inRange(i.issue_date, range))
      .reduce((s, i) => s + i.total, 0) / (1 + purchaseVatRate / 100),
  );
  const byCat = new Map<string, number>();
  let taxes = 0;
  for (const e of data.expenses) {
    if (!inRange(e.expense_date, range)) continue;
    if (e.category === 'impots_taxes') taxes += e.amount;
    else byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  }
  const externalCharges = [...byCat.values()].reduce((s, v) => s + v, 0);
  const personnel = data.payrollRuns
    .filter((r) => inRange(`${r.period}-15`, range))
    .reduce((s, r) => s + r.total_gross + r.total_employer_charges, 0);
  const grossMargin = revenue - purchases;
  const valueAdded = grossMargin - externalCharges;
  const result = valueAdded - taxes - personnel;
  return {
    revenue,
    purchases,
    externalCharges,
    personnel,
    taxes,
    grossMargin,
    valueAdded,
    result,
    resultRate: revenue > 0 ? (result / revenue) * 100 : null,
    lines: [
      { key: 'revenue', label: 'Chiffre d’affaires HT', amount: revenue },
      { key: 'purchases', label: 'Achats de matières et marchandises (HT)', amount: -purchases },
      { key: 'grossMargin', label: 'Marge brute', amount: grossMargin },
      {
        key: 'external',
        label: 'Charges externes',
        amount: -externalCharges,
        details: [...byCat.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ({ label: categoryLabels[k] ?? k, amount: -v })),
      },
      { key: 'valueAdded', label: 'Valeur ajoutée', amount: valueAdded },
      { key: 'taxes', label: 'Impôts et taxes', amount: -taxes },
      { key: 'personnel', label: 'Charges de personnel (brut + charges patronales)', amount: -personnel },
      { key: 'result', label: 'Résultat d’exploitation (indicatif)', amount: result },
    ],
  };
}

export interface MarginRow {
  key: string;
  label: string;
  revenue: number;
  cost: number;
  margin: number;
  marginRate: number | null;
  count: number;
}

function finalize(map: Map<string, Omit<MarginRow, 'margin' | 'marginRate'>>): MarginRow[] {
  return [...map.values()]
    .map((r) => ({ ...r, margin: r.revenue - r.cost, marginRate: r.revenue > 0 ? ((r.revenue - r.cost) / r.revenue) * 100 : null }))
    .sort((a, b) => b.margin - a.margin);
}

function add(map: Map<string, Omit<MarginRow, 'margin' | 'marginRate'>>, key: string, label: string, revenue: number, cost: number) {
  const r = map.get(key) ?? { key, label, revenue: 0, cost: 0, count: 0 };
  r.revenue += revenue;
  r.cost += cost;
  r.count += 1;
  map.set(key, r);
}

type ProjectCosts = Pick<
  Project,
  'id' | 'client_id' | 'type' | 'status' | 'sale_amount' | 'material_cost' | 'labor_cost' | 'subcontract_cost' | 'transport_cost' | 'planned_start'
>;

const projectCost = (p: ProjectCosts) => p.material_cost + p.labor_cost + p.subcontract_cost + p.transport_cost;

/** Marge par client ou par type de projet (coûts réels des projets non annulés). */
export function marginsByProject(
  projects: ProjectCosts[],
  range: DateRange | null,
  groupBy: 'client' | 'type',
  labelOf: (key: string) => string,
): MarginRow[] {
  const map = new Map<string, Omit<MarginRow, 'margin' | 'marginRate'>>();
  for (const p of projects) {
    if (p.status === 'annule' || p.sale_amount <= 0) continue;
    if (range && !inRange(p.planned_start, range)) continue;
    const key = groupBy === 'client' ? p.client_id : p.type;
    add(map, key, labelOf(key), p.sale_amount, projectCost(p));
  }
  return finalize(map);
}

/** Marge par matière : lignes des devis acceptés (prix de vente − coût unitaire × quantité). */
export function marginsByMaterial(
  quotes: Pick<Quote, 'id' | 'status' | 'issue_date'>[],
  lines: Pick<QuoteLine, 'quote_id' | 'material_id' | 'quantity' | 'unit_cost' | 'total'>[],
  range: DateRange | null,
  labelOf: (materialId: string) => string,
): MarginRow[] {
  const accepted = new Set(
    quotes.filter((q) => q.status === 'accepte' && (!range || inRange(q.issue_date, range))).map((q) => q.id),
  );
  const map = new Map<string, Omit<MarginRow, 'margin' | 'marginRate'>>();
  for (const l of lines) {
    if (!l.material_id || !accepted.has(l.quote_id)) continue;
    add(map, l.material_id, labelOf(l.material_id), l.total, Math.round(l.unit_cost * l.quantity));
  }
  return finalize(map);
}

/** Marge par commercial : devis acceptés (total HT − coût de revient). */
export function marginsBySalesRep(
  quotes: Pick<Quote, 'status' | 'issue_date' | 'subtotal' | 'discount' | 'cost_total' | 'sales_rep_id'>[],
  range: DateRange | null,
  labelOf: (id: string) => string,
): MarginRow[] {
  const map = new Map<string, Omit<MarginRow, 'margin' | 'marginRate'>>();
  for (const q of quotes) {
    if (q.status !== 'accepte' || (range && !inRange(q.issue_date, range))) continue;
    const key = q.sales_rep_id ?? 'aucun';
    add(map, key, key === 'aucun' ? 'Sans commercial' : labelOf(key), q.subtotal - q.discount, q.cost_total);
  }
  return finalize(map);
}
