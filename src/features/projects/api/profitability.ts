import type { AfterSalesTicket, Expense, Project } from '@/domain';

/**
 * Rentabilité d'un projet : matière + main-d'œuvre + sous-traitance + transport (+ SAV, autres
 * dépenses imputées) comparés au prix de vente HT. Montants en entiers FCFA.
 */
export type ProjectCostFields = Pick<
  Project,
  | 'sale_amount'
  | 'estimated_cost'
  | 'material_cost'
  | 'labor_cost'
  | 'subcontract_cost'
  | 'transport_cost'
>;

export interface ProfitabilityOptions {
  /** Dépenses imputées au projet (expenses.project_id). */
  expenses?: Pick<Expense, 'category' | 'amount'>[];
  /** Tickets SAV du projet (coût des interventions). */
  tickets?: Pick<AfterSalesTicket, 'cost'>[];
  /** Minutes pointées sur le projet (time_entries). */
  laborMinutes?: number;
  /**
   * Taux horaire chargé (FCFA). Utilisé seulement si le projet n'a pas encore de coût de
   * main-d'œuvre saisi : main-d'œuvre = heures pointées × taux.
   */
  hourlyRate?: number;
  /** Seuil (%) sous lequel la marge est jugée « faible ». */
  lowMarginThreshold?: number;
}

export type ProfitabilityStatus = 'rentable' | 'faible' | 'perte' | 'sans_vente';

export interface Profitability {
  revenue: number;
  material: number;
  labor: number;
  subcontract: number;
  transport: number;
  sav: number;
  other: number;
  totalCost: number;
  margin: number;
  /** Marge / prix de vente, en % (null si pas de prix de vente). */
  marginRate: number | null;
  estimatedCost: number;
  /** Dépassement du coût estimé (positif = dépassement). */
  overrun: number;
  laborHours: number;
  status: ProfitabilityStatus;
}

const SUBCONTRACT_CATEGORIES = new Set(['sous_traitance']);
const TRANSPORT_CATEGORIES = new Set(['transport', 'carburant']);

export function computeProfitability(
  project: ProjectCostFields,
  options: ProfitabilityOptions = {},
): Profitability {
  const { expenses = [], tickets = [], laborMinutes = 0, hourlyRate = 0 } = options;
  const threshold = options.lowMarginThreshold ?? 15;

  let subcontract = project.subcontract_cost;
  let transport = project.transport_cost;
  let other = 0;
  for (const e of expenses) {
    if (SUBCONTRACT_CATEGORIES.has(e.category)) subcontract += e.amount;
    else if (TRANSPORT_CATEGORIES.has(e.category)) transport += e.amount;
    else other += e.amount;
  }
  const laborHours = Math.round((laborMinutes / 60) * 100) / 100;
  const labor =
    project.labor_cost > 0 || hourlyRate <= 0
      ? project.labor_cost
      : Math.round((laborMinutes / 60) * hourlyRate);
  const sav = tickets.reduce((s, t) => s + t.cost, 0);
  const material = project.material_cost;
  const totalCost = material + labor + subcontract + transport + sav + other;
  const revenue = project.sale_amount;
  const margin = revenue - totalCost;
  const marginRate = revenue > 0 ? (margin / revenue) * 100 : null;
  const status: ProfitabilityStatus =
    revenue <= 0
      ? 'sans_vente'
      : margin < 0
        ? 'perte'
        : (marginRate ?? 0) < threshold
          ? 'faible'
          : 'rentable';
  return {
    revenue,
    material,
    labor,
    subcontract,
    transport,
    sav,
    other,
    totalCost,
    margin,
    marginRate,
    estimatedCost: project.estimated_cost,
    overrun: project.estimated_cost > 0 ? totalCost - project.estimated_cost : 0,
    laborHours,
    status,
  };
}

/** Totaux d'un portefeuille de projets. */
export function summarizeProfitability(list: Profitability[]): {
  revenue: number;
  totalCost: number;
  margin: number;
  marginRate: number | null;
  losses: number;
} {
  const revenue = list.reduce((s, p) => s + p.revenue, 0);
  const totalCost = list.reduce((s, p) => s + p.totalCost, 0);
  const margin = revenue - totalCost;
  return {
    revenue,
    totalCost,
    margin,
    marginRate: revenue > 0 ? (margin / revenue) * 100 : null,
    losses: list.filter((p) => p.status === 'perte').length,
  };
}

export const PROFITABILITY_STATUS_LABELS: Record<ProfitabilityStatus, string> = {
  rentable: 'Rentable',
  faible: 'Marge faible',
  perte: 'À perte',
  sans_vente: 'Sans prix de vente',
};
