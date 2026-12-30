/**
 * Calculs du configurateur de devis — fonctions PURES (testées dans pricing.test.ts).
 *
 * Conventions : dimensions en millimètres (entiers), montants en FCFA entiers,
 * surfaces en m² arrondies à 0,01, longueurs en ml arrondies à 0,01.
 */
import type { Finish, ProjectType, Unit } from '@/domain';

/* ------------------------------- Géométrie ------------------------------- */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Surface d'une pièce : L × l (mm) × quantité → m² (arrondi 0,01). */
export function pieceAreaM2(lengthMm: number, widthMm: number, quantity = 1): number {
  if (lengthMm <= 0 || widthMm <= 0 || quantity <= 0) return 0;
  return round2(((lengthMm * widthMm) / 1_000_000) * quantity);
}

/** Côtés façonnés d'une pièce rectangulaire. */
export const EDGE_SIDES = ['aucun', 'avant', 'avant_cotes', 'tour'] as const;
export type EdgeSides = (typeof EDGE_SIDES)[number];
export const EDGE_SIDES_LABELS: Record<EdgeSides, string> = {
  aucun: 'Aucun chant',
  avant: 'Avant seulement',
  avant_cotes: 'Avant + 2 côtés',
  tour: 'Tout le tour',
};

/** Mètres linéaires de chant : selon les côtés façonnés, × quantité (arrondi 0,01). */
export function edgeMl(lengthMm: number, widthMm: number, sides: EdgeSides, quantity = 1): number {
  if (lengthMm <= 0 || quantity <= 0) return 0;
  const w = Math.max(0, widthMm);
  const mm =
    sides === 'aucun'
      ? 0
      : sides === 'avant'
        ? lengthMm
        : sides === 'avant_cotes'
          ? lengthMm + 2 * w
          : 2 * lengthMm + 2 * w;
  return round2((mm / 1000) * quantity);
}

/** Quantité de matière à facturer avec le coefficient de perte / chute (%). */
export function withWaste(areaM2: number, wasteRate: number): number {
  if (areaM2 <= 0) return 0;
  return round2(areaM2 * (1 + Math.max(0, wasteRate) / 100));
}

/** Total d'une ligne : quantité × prix unitaire, remise de ligne en %, arrondi au franc. */
export function lineTotal(quantity: number, unitPrice: number, discountRate = 0): number {
  const gross = quantity * unitPrice;
  return Math.round(gross * (1 - Math.min(100, Math.max(0, discountRate)) / 100));
}

/** Coût d'une ligne : quantité × coût unitaire. */
export function lineCost(quantity: number, unitCost: number): number {
  return Math.round(quantity * unitCost);
}

/* --------------------------- Catalogue par défaut --------------------------- */

export const EDGE_PROFILES = [
  'droit',
  'demi_bosse',
  'quart_de_rond',
  'biseau',
  'bullnose',
] as const;
export type EdgeProfile = (typeof EDGE_PROFILES)[number];
export const EDGE_PROFILE_LABELS: Record<EdgeProfile, string> = {
  droit: 'Droit',
  demi_bosse: 'Demi-bosse',
  quart_de_rond: 'Quart-de-rond',
  biseau: 'Biseau',
  bullnose: 'Bosse complète',
};

/**
 * Tarifs par défaut (FCFA HT). Ce sont des valeurs de départ pré-remplies,
 * modifiables ligne par ligne dans le configurateur.
 */
export const DEFAULT_RATES = {
  edgePerMl: {
    droit: 6500,
    demi_bosse: 9500,
    quart_de_rond: 9500,
    biseau: 9500,
    bullnose: 12000,
  } satisfies Record<EdgeProfile, number>,
  /** Part du prix de façonnage qui correspond au coût (main-d'œuvre + abrasifs). */
  edgeCostRatio: 0.4,
  cutouts: { evier: 15000, plaque: 15000, robinet: 8000 },
  cutoutCostRatio: 0.33,
  posePerM2: { default: 9000, dallage: 6000, facade: 12000 } as const,
  poseCostRatio: 0.5,
  transportLome: 50000,
  transportCostRatio: 0.7,
  wasteRate: { default: 12, dallage: 8, facade: 8 } as const,
  validityDays: 30,
  depositRate: 50,
};

export function defaultPosePrice(type: ProjectType): number {
  if (type === 'dallage') return DEFAULT_RATES.posePerM2.dallage;
  if (type === 'facade') return DEFAULT_RATES.posePerM2.facade;
  return DEFAULT_RATES.posePerM2.default;
}

export function defaultWasteRate(type: ProjectType): number {
  if (type === 'dallage') return DEFAULT_RATES.wasteRate.dallage;
  if (type === 'facade') return DEFAULT_RATES.wasteRate.facade;
  return DEFAULT_RATES.wasteRate.default;
}

/* ------------------------------ Configurateur ------------------------------ */

export const PIECE_KINDS = ['plan', 'credence', 'marche', 'dalle', 'autre'] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const PIECE_KIND_LABELS: Record<PieceKind, string> = {
  plan: 'Plan / plateau',
  credence: 'Crédence',
  marche: 'Marche / contremarche',
  dalle: 'Dalle / carreau',
  autre: 'Autre pièce',
};

export interface PieceInput {
  key: string;
  kind: PieceKind;
  label: string;
  material_id: string;
  thickness_mm: number;
  finish: Finish;
  length_mm: number;
  width_mm: number;
  quantity: number;
  edge_sides: EdgeSides;
  edge_profile: EdgeProfile;
  edge_price: number;
  cut_sink: number;
  cut_hob: number;
  cut_tap: number;
}

export interface MaterialPrice {
  id: string;
  name: string;
  sale_price_m2: number;
  /** Coût de revient au m² (CMUP si connu, sinon prix d'achat). */
  cost_m2: number;
}

export interface FreeLine {
  key: string;
  kind: 'faconnage' | 'autre' | 'pose' | 'transport' | 'decoupe' | 'chant' | 'matiere' | 'credence';
  description: string;
  quantity: number;
  unit: Unit;
  unit_price: number;
  unit_cost: number;
}

export interface QuoteOptions {
  waste_rate: number;
  pose: boolean;
  pose_price_m2: number;
  transport: boolean;
  transport_price: number;
  /** Remise globale : montant FCFA HT. */
  discount: number;
  tax_rate: number;
}

/** Ligne de devis calculée (forme proche de `quote_lines`). */
export interface ComputedLine {
  kind: FreeLine['kind'];
  material_id: string | null;
  description: string;
  finish: Finish | null;
  thickness_mm: number | null;
  length_mm: number | null;
  width_mm: number | null;
  quantity: number;
  unit: Unit;
  unit_price: number;
  unit_cost: number;
  discount_rate: number;
  total: number;
}

export interface QuoteTotals {
  /** Somme des lignes HT (avant remise globale). */
  subtotal: number;
  discount: number;
  /** Net HT = subtotal − remise. */
  net: number;
  tax_rate: number;
  tax_amount: number;
  /** TTC. */
  total: number;
  cost_total: number;
  /** Marge brute = net HT − coût de revient. */
  margin: number;
  /** Taux de marge en % du net HT (null si net nul). */
  margin_rate: number | null;
  area_m2: number;
  edge_ml: number;
}

/** Transforme les pièces + options en lignes de devis. */
export function buildLines(
  pieces: PieceInput[],
  options: QuoteOptions,
  materials: ReadonlyMap<string, MaterialPrice>,
  freeLines: FreeLine[] = [],
  labels: { finish: (f: Finish) => string } = { finish: (f) => f },
): ComputedLine[] {
  const lines: ComputedLine[] = [];
  let poseArea = 0;
  for (const p of pieces) {
    const mat = materials.get(p.material_id);
    const area = pieceAreaM2(p.length_mm, p.width_mm, p.quantity);
    if (!mat || area <= 0) continue;
    poseArea += area;
    const qty = withWaste(area, options.waste_rate);
    const kind = p.kind === 'credence' ? 'credence' : 'matiere';
    lines.push({
      kind,
      material_id: mat.id,
      description: `${p.label || PIECE_KIND_LABELS[p.kind]} — ${mat.name} ${p.thickness_mm / 10} cm, ${labels.finish(p.finish)} (${p.quantity} × ${p.length_mm} × ${p.width_mm} mm, chute ${options.waste_rate} % incluse)`,
      finish: p.finish,
      thickness_mm: p.thickness_mm,
      length_mm: p.length_mm,
      width_mm: p.width_mm,
      quantity: qty,
      unit: 'm2',
      unit_price: mat.sale_price_m2,
      unit_cost: mat.cost_m2,
      discount_rate: 0,
      total: lineTotal(qty, mat.sale_price_m2),
    });
    const ml = edgeMl(p.length_mm, p.width_mm, p.edge_sides, p.quantity);
    if (ml > 0) {
      lines.push({
        kind: 'chant',
        material_id: null,
        description: `Façonnage chant ${EDGE_PROFILE_LABELS[p.edge_profile].toLowerCase()} — ${p.label || PIECE_KIND_LABELS[p.kind]} (${EDGE_SIDES_LABELS[p.edge_sides].toLowerCase()})`,
        finish: null,
        thickness_mm: null,
        length_mm: null,
        width_mm: null,
        quantity: ml,
        unit: 'ml',
        unit_price: p.edge_price,
        unit_cost: Math.round(p.edge_price * DEFAULT_RATES.edgeCostRatio),
        discount_rate: 0,
        total: lineTotal(ml, p.edge_price),
      });
    }
    const cuts: [number, string, number][] = [
      [p.cut_sink, 'Découpe évier', DEFAULT_RATES.cutouts.evier],
      [p.cut_hob, 'Découpe plaque de cuisson', DEFAULT_RATES.cutouts.plaque],
      [p.cut_tap, 'Perçage robinet', DEFAULT_RATES.cutouts.robinet],
    ];
    for (const [count, label, price] of cuts) {
      if (count > 0) {
        lines.push({
          kind: 'decoupe',
          material_id: null,
          description: `${label} — ${p.label || PIECE_KIND_LABELS[p.kind]}`,
          finish: null,
          thickness_mm: null,
          length_mm: null,
          width_mm: null,
          quantity: count,
          unit: 'u',
          unit_price: price,
          unit_cost: Math.round(price * DEFAULT_RATES.cutoutCostRatio),
          discount_rate: 0,
          total: lineTotal(count, price),
        });
      }
    }
  }
  if (options.pose && poseArea > 0) {
    const q = round2(poseArea);
    lines.push({
      kind: 'pose',
      material_id: null,
      description: 'Pose sur chantier',
      finish: null,
      thickness_mm: null,
      length_mm: null,
      width_mm: null,
      quantity: q,
      unit: 'm2',
      unit_price: options.pose_price_m2,
      unit_cost: Math.round(options.pose_price_m2 * DEFAULT_RATES.poseCostRatio),
      discount_rate: 0,
      total: lineTotal(q, options.pose_price_m2),
    });
  }
  if (options.transport && options.transport_price > 0) {
    lines.push({
      kind: 'transport',
      material_id: null,
      description: 'Transport et manutention',
      finish: null,
      thickness_mm: null,
      length_mm: null,
      width_mm: null,
      quantity: 1,
      unit: 'forfait',
      unit_price: options.transport_price,
      unit_cost: Math.round(options.transport_price * DEFAULT_RATES.transportCostRatio),
      discount_rate: 0,
      total: options.transport_price,
    });
  }
  for (const f of freeLines) {
    if (!f.description.trim() || f.quantity <= 0) continue;
    lines.push({
      kind: f.kind,
      material_id: null,
      description: f.description.trim(),
      finish: null,
      thickness_mm: null,
      length_mm: null,
      width_mm: null,
      quantity: f.quantity,
      unit: f.unit,
      unit_price: f.unit_price,
      unit_cost: f.unit_cost,
      discount_rate: 0,
      total: lineTotal(f.quantity, f.unit_price),
    });
  }
  return lines;
}

/** Totaux d'un devis : HT, remise, TVA, TTC, coût et marge. */
export function computeTotals(
  lines: Pick<ComputedLine, 'quantity' | 'unit' | 'unit_cost' | 'total'>[],
  discount: number,
  taxRate: number,
  extra: { area_m2?: number; edge_ml?: number } = {},
): QuoteTotals {
  const subtotal = lines.reduce((s, l) => s + Math.round(l.total), 0);
  const d = Math.min(Math.max(0, Math.round(discount)), subtotal);
  const net = subtotal - d;
  const tax = Math.round((net * taxRate) / 100);
  const cost = lines.reduce((s, l) => s + lineCost(l.quantity, l.unit_cost), 0);
  const margin = net - cost;
  return {
    subtotal,
    discount: d,
    net,
    tax_rate: taxRate,
    tax_amount: tax,
    total: net + tax,
    cost_total: cost,
    margin,
    margin_rate: net > 0 ? (margin / net) * 100 : null,
    area_m2: extra.area_m2 ?? 0,
    edge_ml: extra.edge_ml ?? 0,
  };
}

/** Surface et ml cumulés des pièces (pour le récapitulatif). */
export function piecesSummary(pieces: PieceInput[]): { area_m2: number; edge_ml: number } {
  let area = 0;
  let ml = 0;
  for (const p of pieces) {
    area += pieceAreaM2(p.length_mm, p.width_mm, p.quantity);
    ml += edgeMl(p.length_mm, p.width_mm, p.edge_sides, p.quantity);
  }
  return { area_m2: round2(area), edge_ml: round2(ml) };
}

/** Taux de marge → ton de badge (seuils d'affichage, pas de règle métier). */
export function marginTone(rate: number | null): 'success' | 'warning' | 'danger' | 'neutral' {
  if (rate === null) return 'neutral';
  if (rate >= 35) return 'success';
  if (rate >= 20) return 'warning';
  return 'danger';
}

/* ------------------------------- Facturation ------------------------------- */

export interface InvoiceAmounts {
  subtotal: number;
  tax_amount: number;
  total: number;
}

/**
 * Montants d'une facture d'acompte ou de situation : `percent` % du net HT de la commande.
 */
export function partialInvoiceAmounts(
  orderNetHt: number,
  percent: number,
  taxRate: number,
): InvoiceAmounts {
  const ht = Math.round((orderNetHt * Math.min(100, Math.max(0, percent))) / 100);
  const tax = Math.round((ht * taxRate) / 100);
  return { subtotal: ht, tax_amount: tax, total: ht + tax };
}

/**
 * Facture finale = solde : ce qui reste après les factures déjà émises.
 * Le TTC est calculé par différence pour que la somme des factures tombe juste au franc.
 */
export function finalInvoiceAmounts(
  order: { net_ht: number; total_ttc: number },
  previous: InvoiceAmounts[],
): InvoiceAmounts {
  const prevHt = previous.reduce((s, i) => s + i.subtotal, 0);
  const prevTtc = previous.reduce((s, i) => s + i.total, 0);
  const ht = Math.max(0, order.net_ht - prevHt);
  const ttc = Math.max(0, order.total_ttc - prevTtc);
  return { subtotal: ht, tax_amount: ttc - ht, total: ttc };
}

/** Net HT d'une commande à partir de son TTC (quand on ne connaît pas le devis). */
export function htFromTtc(ttc: number, taxRate: number): number {
  return Math.round(ttc / (1 + taxRate / 100));
}

/** Reste à payer d'une facture (avoirs imputés déduits). */
export function invoiceBalance(
  invoice: { total: number; amount_paid: number },
  creditNotesAmount = 0,
): number {
  return Math.max(0, invoice.total - invoice.amount_paid - creditNotesAmount);
}

/** Statut après un encaissement ou un avoir. */
export function statusAfterPayment(
  invoice: { total: number; due_date: string },
  paid: number,
  credited: number,
  today: string,
): 'payee' | 'partiellement_payee' | 'en_retard' | 'emise' {
  const balance = invoice.total - paid - credited;
  if (balance <= 0) return 'payee';
  if (invoice.due_date < today) return 'en_retard';
  return paid > 0 || credited > 0 ? 'partiellement_payee' : 'emise';
}

/** Jours de retard (0 si non échue). */
export function daysOverdue(dueDate: string, today: string): number {
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`);
  return ms > 0 ? Math.floor(ms / 86_400_000) : 0;
}

/**
 * Niveau de relance attendu selon les paliers paramétrés (jours après échéance).
 * Ex. paliers [7, 15, 30, 60] et 20 jours de retard → niveau 2.
 */
export function expectedReminderLevel(overdueDays: number, levels: readonly number[]): number {
  return levels.filter((d) => overdueDays >= d).length;
}

/** Totaux enregistrés d'un devis (font foi : le coût est figé à la création). */
export function totalsFromQuote(q: {
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  cost_total: number;
}): QuoteTotals {
  const net = q.subtotal - q.discount;
  const margin = net - q.cost_total;
  return {
    subtotal: q.subtotal,
    discount: q.discount,
    net,
    tax_rate: q.tax_rate,
    tax_amount: q.tax_amount,
    total: q.total,
    cost_total: q.cost_total,
    margin,
    margin_rate: net > 0 ? (margin / net) * 100 : null,
    area_m2: 0,
    edge_ml: 0,
  };
}
