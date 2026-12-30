import type { EntityOf, InputOf } from '@/domain';
import { mmToM2 } from '@/lib/format';

/**
 * Logique métier PURE des achats : totaux, frais d'approche, réception → stock, CMUP,
 * factures fournisseurs. Aucun accès aux données : tout est testable.
 */

type PurchaseOrder = EntityOf<'purchase_orders'>;
type PoLine = EntityOf<'po_lines'>;
type SupplierInvoice = EntityOf<'supplier_invoices'>;

/** Tolérance de réception : une ligne reçue à 98 % est considérée soldée (m² de tranches). */
export const RECEPTION_TOLERANCE = 0.02;

export function lineTotal(quantity: number, unitPrice: number): number {
  return Math.round(Math.max(0, quantity) * Math.max(0, unitPrice));
}

export interface PoFees {
  freight_cost: number;
  customs_cost: number;
  other_costs: number;
}

export function feesTotal(f: Partial<PoFees>): number {
  return Math.round((f.freight_cost ?? 0) + (f.customs_cost ?? 0) + (f.other_costs ?? 0));
}

export function poTotals(lines: { quantity: number; unit_price: number }[], fees: Partial<PoFees>) {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l.quantity, l.unit_price), 0);
  const fees_total = feesTotal(fees);
  return { subtotal, fees_total, total: subtotal + fees_total };
}

/**
 * Répartit les frais d'approche (transport, douane, divers) au prorata de la valeur des lignes.
 * La somme des parts est EXACTEMENT égale aux frais (méthode du plus fort reste).
 */
export function allocateLandedCosts(
  lines: readonly { id: string; total: number }[],
  fees: number,
): Map<string, number> {
  const out = new Map<string, number>();
  const base = lines.reduce((s, l) => s + Math.max(0, l.total), 0);
  if (!lines.length) return out;
  if (base <= 0) {
    // Sans valeur : répartition égale.
    const each = Math.floor(fees / lines.length);
    lines.forEach((l, i) => out.set(l.id, each + (i < fees - each * lines.length ? 1 : 0)));
    return out;
  }
  const raw = lines.map((l) => ({ id: l.id, exact: (fees * Math.max(0, l.total)) / base }));
  let allocated = 0;
  for (const r of raw) {
    const v = Math.floor(r.exact);
    out.set(r.id, v);
    allocated += v;
  }
  const rest = Math.round(fees - allocated);
  [...raw]
    .sort((a, b) => (b.exact % 1) - (a.exact % 1))
    .slice(0, rest)
    .forEach((r) => out.set(r.id, (out.get(r.id) ?? 0) + 1));
  return out;
}

/** Coût de revient unitaire d'une ligne, frais d'approche inclus (FCFA / unité). */
export function landedUnitCost(line: Pick<PoLine, 'total' | 'quantity'>, allocated: number): number {
  if (line.quantity <= 0) return 0;
  return Math.round((line.total + allocated) / line.quantity);
}

export function landedCostTable(po: Pick<PurchaseOrder, keyof PoFees>, lines: readonly PoLine[]) {
  const alloc = allocateLandedCosts(lines, feesTotal(po));
  return lines.map((l) => {
    const a = alloc.get(l.id) ?? 0;
    return {
      line: l,
      allocated: a,
      landed_total: l.total + a,
      landed_unit_cost: landedUnitCost(l, a),
      coefficient: l.total > 0 ? (l.total + a) / l.total : 1,
    };
  });
}

export function lineRemaining(l: Pick<PoLine, 'quantity' | 'received_quantity'>): number {
  return Math.max(0, Math.round((l.quantity - l.received_quantity) * 100) / 100);
}

export function lineComplete(l: Pick<PoLine, 'quantity' | 'received_quantity'>): boolean {
  return l.received_quantity >= l.quantity * (1 - RECEPTION_TOLERANCE);
}

/* ----------------------------------- Réception ----------------------------------- */

/** Saisie de réception d'une ligne matière : N tranches de L × l × ép. */
export interface SlabReceptionInput {
  po_line_id: string;
  slab_count: number;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  location_id: string | null;
  lot?: string | null;
}
/** Saisie de réception d'une ligne non matière (consommable, accessoire…). */
export interface QtyReceptionInput {
  po_line_id: string;
  quantity: number;
}
export type ReceptionInput = SlabReceptionInput | QtyReceptionInput;

export function isSlabInput(i: ReceptionInput): i is SlabReceptionInput {
  return 'slab_count' in i;
}

export interface ReceptionPlan {
  lineUpdates: { id: string; received_quantity: number }[];
  receptionLines: { po_line_id: string; quantity: number }[];
  status: PurchaseOrder['status'];
  isPartial: boolean;
  slabs: (Omit<InputOf<'slabs'>, 'material_id'> & { material_id: string; unit_cost_m2: number })[];
  consumables: { consumable_id: string; quantity: number; unit_cost: number }[];
  /** Nouveau CMUP par matière. */
  cmup: { material_id: string; cmup_m2: number }[];
  /** m² reçus par matière (pour les mouvements et le contrôle). */
  receivedArea: Map<string, number>;
}

/**
 * Calcule TOUT ce qu'une réception doit écrire, sans rien écrire :
 * quantités reçues, statut du bon, tranches à créer (codes, m², coût de revient avec frais),
 * entrées de consommables et nouveau CMUP des matières.
 */
export function planReception(args: {
  po: Pick<PurchaseOrder, 'number' | keyof PoFees>;
  lines: readonly PoLine[];
  inputs: readonly ReceptionInput[];
  /** Codes de tranches existants (pour la numérotation). */
  slabCodes: readonly string[];
  /** Stock actuel par matière : m² en stock et CMUP. */
  materialStock: ReadonlyMap<string, { area_m2: number; cmup_m2: number }>;
  receivedAt: string;
}): ReceptionPlan {
  const { po, lines, inputs, materialStock, receivedAt } = args;
  const landed = new Map(landedCostTable(po, lines).map((r) => [r.line.id, r.landed_unit_cost]));
  const lineById = new Map(lines.map((l) => [l.id, l]));
  const received = new Map(lines.map((l) => [l.id, l.received_quantity]));
  const receptionLines: { po_line_id: string; quantity: number }[] = [];
  const slabs: ReceptionPlan['slabs'] = [];
  const consumables: ReceptionPlan['consumables'] = [];
  const receivedArea = new Map<string, number>();
  const receivedCost = new Map<string, number>();
  let seq = maxSeq(args.slabCodes, 'TR');

  for (const input of inputs) {
    const line = lineById.get(input.po_line_id);
    if (!line) throw new Error('Ligne de commande inconnue.');
    const unitCost = landed.get(line.id) ?? line.unit_price;
    let qty = 0;
    if (isSlabInput(input)) {
      if (!line.material_id) throw new Error(`La ligne « ${line.description} » n'est pas une matière.`);
      const count = Math.floor(input.slab_count);
      if (count <= 0) continue;
      if (input.length_mm <= 0 || input.width_mm <= 0 || input.thickness_mm <= 0)
        throw new Error(`Dimensions invalides pour « ${line.description} ».`);
      const area = mmToM2(input.length_mm, input.width_mm);
      for (let k = 0; k < count; k++) {
        seq += 1;
        slabs.push({
          code: `TR-${String(seq).padStart(5, '0')}`,
          material_id: line.material_id,
          lot: input.lot?.trim() || po.number,
          length_mm: Math.round(input.length_mm),
          width_mm: Math.round(input.width_mm),
          thickness_mm: Math.round(input.thickness_mm),
          area_m2: area,
          location_id: input.location_id,
          status: 'disponible',
          unit_cost: Math.round(area * unitCost),
          received_at: receivedAt,
          unit_cost_m2: unitCost,
        });
      }
      qty = Math.round(area * count * 100) / 100;
      receivedArea.set(line.material_id, round2((receivedArea.get(line.material_id) ?? 0) + qty));
      receivedCost.set(line.material_id, (receivedCost.get(line.material_id) ?? 0) + qty * unitCost);
    } else {
      qty = Math.max(0, input.quantity);
      if (qty <= 0) continue;
      if (line.consumable_id)
        consumables.push({ consumable_id: line.consumable_id, quantity: qty, unit_cost: unitCost });
      if (line.material_id) {
        receivedArea.set(line.material_id, round2((receivedArea.get(line.material_id) ?? 0) + qty));
        receivedCost.set(line.material_id, (receivedCost.get(line.material_id) ?? 0) + qty * unitCost);
      }
    }
    received.set(line.id, round2((received.get(line.id) ?? 0) + qty));
    receptionLines.push({ po_line_id: line.id, quantity: qty });
  }

  if (!receptionLines.length) throw new Error('Rien à réceptionner : saisissez au moins une quantité.');

  const lineUpdates = lines
    .filter((l) => received.get(l.id) !== l.received_quantity)
    .map((l) => ({ id: l.id, received_quantity: received.get(l.id)! }));
  const allComplete = lines.every((l) =>
    lineComplete({ quantity: l.quantity, received_quantity: received.get(l.id) ?? 0 }),
  );

  const cmup = [...receivedArea.entries()].map(([materialId, area]) => {
    const stock = materialStock.get(materialId) ?? { area_m2: 0, cmup_m2: 0 };
    const inCost = area > 0 ? (receivedCost.get(materialId) ?? 0) / area : 0;
    const q0 = Math.max(0, stock.area_m2);
    const value = q0 <= 0 ? inCost : (q0 * stock.cmup_m2 + area * inCost) / (q0 + area);
    return { material_id: materialId, cmup_m2: Math.round(value) };
  });

  return {
    lineUpdates,
    receptionLines,
    status: allComplete ? 'recu' : 'partiellement_recu',
    isPartial: !allComplete,
    slabs,
    consumables,
    cmup,
    receivedArea,
  };
}

/* -------------------------------- Factures & paiements -------------------------------- */

export function invoiceStatus(
  inv: Pick<SupplierInvoice, 'total' | 'amount_paid' | 'due_date'>,
  today: string,
): SupplierInvoice['status'] {
  if (inv.amount_paid >= inv.total) return 'payee';
  if (inv.due_date < today) return 'en_retard';
  if (inv.amount_paid > 0) return 'partiellement_payee';
  return 'a_payer';
}

export function applyPayment(
  inv: Pick<SupplierInvoice, 'total' | 'amount_paid' | 'due_date'>,
  amount: number,
  today: string,
): { amount_paid: number; status: SupplierInvoice['status'] } {
  const pay = Math.round(amount);
  if (pay <= 0) throw new Error('Le montant doit être positif.');
  const remaining = inv.total - inv.amount_paid;
  if (pay > remaining) throw new Error('Le paiement dépasse le reste à payer.');
  const amount_paid = inv.amount_paid + pay;
  return { amount_paid, status: invoiceStatus({ ...inv, amount_paid }, today) };
}

export function addDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* --------------------------------- Numérotation --------------------------------- */

/**
 * Prochain numéro selon un format « BC-{YYYY}-{####} » (paramètres > numérotation).
 * Le compteur repart à 1 chaque année.
 */
export function nextDocNumber(pattern: string, existing: readonly string[], dateIso: string): string {
  const year = dateIso.slice(0, 4);
  const hashes = /\{(#+)\}/.exec(pattern)?.[1]?.length ?? 4;
  const prefix = pattern.replace('{YYYY}', year).replace(/\{#+\}/, '');
  let max = 0;
  for (const n of existing) {
    if (!n.startsWith(prefix)) continue;
    const v = Number(n.slice(prefix.length));
    if (Number.isFinite(v)) max = Math.max(max, v);
  }
  return `${prefix}${String(max + 1).padStart(hashes, '0')}`;
}

/* ------------------------------ Historique des prix ------------------------------ */

export interface PricePoint {
  material_id: string | null;
  consumable_id: string | null;
  description: string;
  date: string;
  po_number: string;
  unit_price: number;
  /** Variation vs l'achat précédent du même article (%), null pour le premier. */
  change: number | null;
}

export function priceHistory(
  orders: readonly Pick<PurchaseOrder, 'id' | 'number' | 'order_date' | 'status'>[],
  lines: readonly PoLine[],
): PricePoint[] {
  const poById = new Map(orders.filter((o) => o.status !== 'annule').map((o) => [o.id, o]));
  const points = lines
    .filter((l) => poById.has(l.purchase_order_id))
    .map((l) => {
      const po = poById.get(l.purchase_order_id)!;
      return {
        material_id: l.material_id,
        consumable_id: l.consumable_id,
        description: l.description,
        date: po.order_date,
        po_number: po.number,
        unit_price: l.unit_price,
        change: null as number | null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = new Map<string, number>();
  for (const p of points) {
    const key = p.material_id ?? p.consumable_id ?? p.description;
    const prev = last.get(key);
    p.change = prev ? ((p.unit_price - prev) / prev) * 100 : null;
    last.set(key, p.unit_price);
  }
  return points.reverse();
}

function maxSeq(codes: readonly string[], prefix: string): number {
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const c of codes) {
    const m = re.exec(c);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
