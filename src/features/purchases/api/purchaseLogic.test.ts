import type { EntityOf } from '@/domain';
import {
  allocateLandedCosts,
  applyPayment,
  invoiceStatus,
  landedCostTable,
  nextDocNumber,
  planReception,
  poTotals,
  priceHistory,
} from './purchaseLogic';

const base = {
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  created_by: null,
  deleted_at: null,
};

function line(p: Partial<EntityOf<'po_lines'>> & { id: string; quantity: number; unit_price: number }) {
  return {
    ...base,
    purchase_order_id: 'po1',
    material_id: null,
    consumable_id: null,
    description: p.id,
    unit: 'm2',
    received_quantity: 0,
    total: Math.round(p.quantity * p.unit_price),
    ...p,
  } as EntityOf<'po_lines'>;
}

describe('totaux et frais d’approche', () => {
  it('calcule le total du bon', () => {
    expect(
      poTotals(
        [
          { quantity: 10, unit_price: 50_000 },
          { quantity: 2.5, unit_price: 3_000 },
        ],
        { freight_cost: 40_000, customs_cost: 60_000, other_costs: 0 },
      ),
    ).toEqual({ subtotal: 507_500, fees_total: 100_000, total: 607_500 });
  });

  it('répartit les frais au prorata de la valeur, somme exacte', () => {
    const alloc = allocateLandedCosts(
      [
        { id: 'a', total: 1_000_000 },
        { id: 'b', total: 500_000 },
        { id: 'c', total: 250_000 },
      ],
      100_001,
    );
    expect(alloc.get('a')).toBe(57_143);
    expect(alloc.get('b')).toBe(28_572);
    expect(alloc.get('c')).toBe(14_286);
    expect([...alloc.values()].reduce((a, b) => a + b, 0)).toBe(100_001);
  });

  it('coût de revient unitaire frais compris', () => {
    const lines = [line({ id: 'm', quantity: 100, unit_price: 40_000, material_id: 'mat' })];
    const [row] = landedCostTable({ freight_cost: 200_000, customs_cost: 600_000, other_costs: 0 }, lines);
    expect(row!.landed_unit_cost).toBe(48_000);
    expect(row!.coefficient).toBeCloseTo(1.2);
  });
});

describe('réception → stock', () => {
  const lines = [
    line({ id: 'l1', quantity: 20, unit_price: 50_000, material_id: 'mat1' }),
    line({ id: 'l2', quantity: 10, unit_price: 2_000, consumable_id: 'colle', unit: 'u' }),
  ];
  const po = { number: 'BC-2026-0007', freight_cost: 0, customs_cost: 100_000, other_costs: 0 };

  it('crée les tranches avec codes, m² et coût frais compris, et un CMUP pondéré', () => {
    const plan = planReception({
      po,
      lines,
      inputs: [
        {
          po_line_id: 'l1',
          slab_count: 2,
          length_mm: 3000,
          width_mm: 1800,
          thickness_mm: 20,
          location_id: 'ch1',
        },
      ],
      slabCodes: ['TR-00300', 'TR-00012'],
      materialStock: new Map([['mat1', { area_m2: 10.8, cmup_m2: 45_000 }]]),
      receivedAt: '2026-12-29',
    });
    expect(plan.slabs.map((s) => s.code)).toEqual(['TR-00301', 'TR-00302']);
    expect(plan.slabs[0]!.area_m2).toBe(5.4);
    expect(plan.slabs[0]!.lot).toBe('BC-2026-0007');
    // Frais 100 000 répartis : l1 (1 000 000) reçoit 98 039 → 54 902 / m²
    expect(plan.slabs[0]!.unit_cost_m2).toBe(54_902);
    expect(plan.slabs[0]!.unit_cost).toBe(Math.round(5.4 * 54_902));
    expect(plan.lineUpdates).toEqual([{ id: 'l1', received_quantity: 10.8 }]);
    expect(plan.status).toBe('partiellement_recu');
    expect(plan.isPartial).toBe(true);
    // CMUP = (10,8 × 45 000 + 10,8 × 54 902) / 21,6
    expect(plan.cmup).toEqual([{ material_id: 'mat1', cmup_m2: 49_951 }]);
  });

  it('réception totale (tolérance 2 %) → statut reçu, consommables entrés', () => {
    const plan = planReception({
      po,
      lines,
      inputs: [
        { po_line_id: 'l1', slab_count: 4, length_mm: 2900, width_mm: 1700, thickness_mm: 20, location_id: null },
        { po_line_id: 'l2', quantity: 10 },
      ],
      slabCodes: [],
      materialStock: new Map(),
      receivedAt: '2026-12-29',
    });
    // 4 × 4,93 = 19,72 m² ≥ 98 % de 20
    expect(plan.status).toBe('recu');
    expect(plan.slabs).toHaveLength(4);
    expect(plan.slabs[0]!.code).toBe('TR-00001');
    expect(plan.consumables).toEqual([{ consumable_id: 'colle', quantity: 10, unit_cost: 2_196 }]);
  });

  it('refuse une réception vide', () => {
    expect(() =>
      planReception({
        po,
        lines,
        inputs: [{ po_line_id: 'l2', quantity: 0 }],
        slabCodes: [],
        materialStock: new Map(),
        receivedAt: '2026-12-29',
      }),
    ).toThrow(/Rien à réceptionner/);
  });
});

describe('factures et paiements fournisseurs', () => {
  it('statut selon le payé et l’échéance', () => {
    expect(invoiceStatus({ total: 100, amount_paid: 0, due_date: '2026-12-31' }, '2026-12-29')).toBe('a_payer');
    expect(invoiceStatus({ total: 100, amount_paid: 40, due_date: '2026-12-31' }, '2026-12-29')).toBe('partiellement_payee');
    expect(invoiceStatus({ total: 100, amount_paid: 40, due_date: '2026-12-01' }, '2026-12-29')).toBe('en_retard');
    expect(invoiceStatus({ total: 100, amount_paid: 100, due_date: '2026-12-01' }, '2026-12-29')).toBe('payee');
  });
  it('applique un paiement partiel puis total', () => {
    const inv = { total: 1_000_000, amount_paid: 0, due_date: '2027-01-31' };
    const p1 = applyPayment(inv, 400_000, '2026-12-29');
    expect(p1).toEqual({ amount_paid: 400_000, status: 'partiellement_payee' });
    expect(applyPayment({ ...inv, ...p1 }, 600_000, '2026-12-29').status).toBe('payee');
    expect(() => applyPayment({ ...inv, ...p1 }, 700_000, '2026-12-29')).toThrow();
  });
});

describe('numérotation et historique des prix', () => {
  it('numéro suivant par année', () => {
    expect(nextDocNumber('BC-{YYYY}-{####}', ['BC-2026-0011', 'BC-2025-0040'], '2026-12-29')).toBe('BC-2026-0012');
    expect(nextDocNumber('BC-{YYYY}-{####}', ['BC-2026-0011'], '2027-01-02')).toBe('BC-2027-0001');
  });
  it('variation du prix vs l’achat précédent', () => {
    const orders = [
      { id: 'a', number: 'BC-1', order_date: '2026-01-10', status: 'recu' as const },
      { id: 'b', number: 'BC-2', order_date: '2026-06-10', status: 'recu' as const },
    ];
    const lines = [
      line({ id: 'x', purchase_order_id: 'a', material_id: 'm', quantity: 1, unit_price: 50_000 }),
      line({ id: 'y', purchase_order_id: 'b', material_id: 'm', quantity: 1, unit_price: 55_000 }),
    ];
    const h = priceHistory(orders, lines);
    expect(h[0]!.po_number).toBe('BC-2');
    expect(h[0]!.change).toBeCloseTo(10);
    expect(h[1]!.change).toBeNull();
  });
});
