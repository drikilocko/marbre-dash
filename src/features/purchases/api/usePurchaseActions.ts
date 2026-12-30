import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { queryKeys, useDataSource, type DataSource } from '@/data';
import type { EntityName, EntityOf, InputOf } from '@/domain';
import { todayIso } from '@/lib/format';
import {
  addDays,
  applyPayment,
  lineTotal,
  nextDocNumber,
  planReception,
  poTotals,
  type PoFees,
  type ReceptionInput,
} from './purchaseLogic';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type SupplierInvoice = EntityOf<'supplier_invoices'>;

export const DEFAULT_PO_PATTERN = 'BC-{YYYY}-{####}';
const IN_STOCK: EntityOf<'slabs'>['status'][] = ['disponible', 'reservee', 'en_decoupe'];

export interface PoDraftLine {
  material_id: string | null;
  consumable_id: string | null;
  description: string;
  quantity: number;
  unit: InputOf<'po_lines'>['unit'];
  unit_price: number;
}

export interface PoDraft extends PoFees {
  supplier_id: string;
  order_date: string;
  expected_date: string | null;
  status: 'brouillon' | 'envoye';
  container_number: string | null;
  customs_status: PurchaseOrder['customs_status'];
  notes: string | null;
  lines: PoDraftLine[];
}

/** Lit le format de numérotation des bons de commande (paramètres), sinon le défaut. */
async function poPattern(ds: DataSource): Promise<string> {
  try {
    const [s] = await ds.repo('settings').list({ where: { key: 'numbering' }, limit: 1 });
    const v = (s?.value as { purchase_order?: unknown } | undefined)?.purchase_order;
    return typeof v === 'string' && v.includes('{') ? v : DEFAULT_PO_PATTERN;
  } catch {
    return DEFAULT_PO_PATTERN;
  }
}

export function createPurchaseActions(ds: DataSource) {
  return {
    async createOrder(draft: PoDraft) {
      if (!draft.lines.length) throw new Error('Ajoutez au moins une ligne.');
      const existing = await ds.repo('purchase_orders').list({ includeDeleted: true });
      const number = nextDocNumber(
        await poPattern(ds),
        existing.map((p) => p.number),
        draft.order_date,
      );
      const totals = poTotals(draft.lines, draft);
      const po = await ds.repo('purchase_orders').create({
        number,
        supplier_id: draft.supplier_id,
        status: draft.status,
        order_date: draft.order_date,
        expected_date: draft.expected_date,
        subtotal: totals.subtotal,
        freight_cost: Math.round(draft.freight_cost),
        customs_cost: Math.round(draft.customs_cost),
        other_costs: Math.round(draft.other_costs),
        total: totals.total,
        container_number: draft.container_number,
        customs_status: draft.customs_status,
        notes: draft.notes,
      });
      await ds.repo('po_lines').createMany(
        draft.lines.map((l) => ({
          purchase_order_id: po.id,
          material_id: l.material_id,
          consumable_id: l.consumable_id,
          description: l.description,
          quantity: l.quantity,
          unit: l.unit,
          unit_price: Math.round(l.unit_price),
          received_quantity: 0,
          total: lineTotal(l.quantity, l.unit_price),
        })),
      );
      return po;
    },

    async setStatus(po: PurchaseOrder, status: PurchaseOrder['status']) {
      return ds.repo('purchase_orders').update(po.id, { status });
    },

    async setCustoms(po: PurchaseOrder, customs_status: PurchaseOrder['customs_status']) {
      return ds.repo('purchase_orders').update(po.id, { customs_status });
    },

    /** Met à jour les frais d'approche et recalcule le total. */
    async updateFees(po: PurchaseOrder, fees: PoFees) {
      const total =
        po.subtotal + Math.round(fees.freight_cost + fees.customs_cost + fees.other_costs);
      return ds.repo('purchase_orders').update(po.id, {
        freight_cost: Math.round(fees.freight_cost),
        customs_cost: Math.round(fees.customs_cost),
        other_costs: Math.round(fees.other_costs),
        total,
      });
    },

    /**
     * Réception (partielle ou totale) : crée la réception, les tranches (avec codes et coût de
     * revient frais compris), les entrées de consommables, les mouvements de stock,
     * recalcule le CMUP et le statut du bon.
     */
    async receive(
      po: PurchaseOrder,
      inputs: ReceptionInput[],
      opts: { receivedAt?: string; receivedBy?: string | null; notes?: string | null } = {},
    ) {
      const receivedAt = opts.receivedAt ?? todayIso();
      const lines = await ds.repo('po_lines').list({ where: { purchase_order_id: po.id } });
      const allSlabs = await ds.repo('slabs').list({ includeDeleted: true });
      const materialIds = [...new Set(lines.map((l) => l.material_id).filter(Boolean))] as string[];
      const materials = materialIds.length
        ? await ds.repo('materials').list({ where: { id: materialIds } })
        : [];
      const materialStock = new Map(
        materials.map((m) => [
          m.id,
          {
            cmup_m2: m.cmup_m2,
            area_m2: allSlabs
              .filter((s) => !s.deleted_at && s.material_id === m.id && IN_STOCK.includes(s.status))
              .reduce((a, s) => a + s.area_m2, 0),
          },
        ]),
      );
      const plan = planReception({
        po,
        lines,
        inputs,
        slabCodes: allSlabs.map((s) => s.code),
        materialStock,
        receivedAt,
      });

      const reception = await ds.repo('receptions').create({
        purchase_order_id: po.id,
        received_at: receivedAt,
        received_by: opts.receivedBy ?? null,
        is_partial: plan.isPartial,
        lines: plan.receptionLines,
        notes: opts.notes ?? null,
      });
      for (const u of plan.lineUpdates)
        await ds.repo('po_lines').update(u.id, { received_quantity: u.received_quantity });

      const moved_at = new Date().toISOString();
      if (plan.slabs.length) {
        const created = await ds
          .repo('slabs')
          .createMany(plan.slabs.map(({ unit_cost_m2: _u, ...s }) => s));
        await ds.repo('stock_movements').createMany(
          created.map((s, i) => ({
            type: 'entree' as const,
            item_type: 'slab' as const,
            item_id: s.id,
            material_id: s.material_id,
            quantity: s.area_m2,
            unit: 'm2' as const,
            unit_cost: plan.slabs[i]!.unit_cost_m2,
            to_location_id: s.location_id,
            reference: po.number,
            moved_at,
            notes: 'Réception fournisseur',
          })),
        );
      }
      for (const c of plan.consumables) {
        const item = await ds.repo('consumables').getOrThrow(c.consumable_id);
        const q0 = Math.max(0, item.quantity);
        const unit_cost =
          q0 + c.quantity > 0
            ? Math.round((q0 * item.unit_cost + c.quantity * c.unit_cost) / (q0 + c.quantity))
            : c.unit_cost;
        await ds.repo('consumables').update(item.id, { quantity: item.quantity + c.quantity, unit_cost });
        await ds.repo('stock_movements').create({
          type: 'entree',
          item_type: 'consumable',
          item_id: item.id,
          quantity: c.quantity,
          unit: item.unit,
          unit_cost: c.unit_cost,
          to_location_id: item.location_id,
          reference: po.number,
          moved_at,
          notes: 'Réception fournisseur',
        });
      }
      for (const c of plan.cmup) await ds.repo('materials').update(c.material_id, { cmup_m2: c.cmup_m2 });
      await ds.repo('purchase_orders').update(po.id, {
        status: plan.status,
        customs_status: po.customs_status === 'non_applicable' ? po.customs_status : 'dedouane',
      });
      return { reception, plan };
    },

    async createInvoice(
      po: PurchaseOrder,
      input: { number: string; issue_date: string; due_date?: string; total?: number },
    ) {
      const supplier = await ds.repo('suppliers').getOrThrow(po.supplier_id);
      return ds.repo('supplier_invoices').create({
        number: input.number.trim(),
        supplier_id: po.supplier_id,
        purchase_order_id: po.id,
        issue_date: input.issue_date,
        due_date: input.due_date ?? addDays(input.issue_date, supplier.payment_terms_days),
        total: Math.round(input.total ?? po.total),
        amount_paid: 0,
        status: 'a_payer',
      });
    },

    async pay(invoice: SupplierInvoice, amount: number, today = todayIso()) {
      const next = applyPayment(invoice, amount, today);
      return ds.repo('supplier_invoices').update(invoice.id, next);
    },
  };
}

export type PurchaseActions = ReturnType<typeof createPurchaseActions>;

const TOUCHED: EntityName[] = [
  'purchase_orders',
  'po_lines',
  'receptions',
  'supplier_invoices',
  'slabs',
  'consumables',
  'materials',
  'stock_movements',
];

export function usePurchaseActions() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const actions = useMemo(() => createPurchaseActions(ds), [ds]);
  const run = useCallback(
    async <T>(fn: (a: PurchaseActions) => Promise<T>): Promise<T> => {
      try {
        return await fn(actions);
      } finally {
        await Promise.all(TOUCHED.map((e) => qc.invalidateQueries({ queryKey: queryKeys.all(e) })));
      }
    },
    [actions, qc],
  );
  return { actions, run };
}
