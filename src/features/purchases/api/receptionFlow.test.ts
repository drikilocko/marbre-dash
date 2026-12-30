import { getDataRuntime, readConfig, type DataRuntime, type DataSource } from '@/data';
import { resetDataRuntime } from '@/data/datasource';
import { createPurchaseActions } from './usePurchaseActions';

/** Parcours bon de commande → réceptions (tranches, mouvements, CMUP) → facture → paiement, sur la base locale. */
// IndexedDB simulée : laisser de la marge sur un poste chargé.
vi.setConfig({ testTimeout: 30_000 });

let runtime: DataRuntime;
let ds: DataSource;

// Base locale isolée (IndexedDB simulée), sans données de démonstration.
beforeEach(() => {
  resetDataRuntime();
  runtime = getDataRuntime(readConfig({}));
  ds = runtime.source;
});
afterEach(async () => {
  await runtime.db?.delete();
  resetDataRuntime();
});

async function fixtures() {
  const supplier = await ds.repo('suppliers').create({
    code: 'FRN-001',
    name: 'Carrara Export',
    country: 'Italie',
    payment_terms_days: 60,
  });
  const material = await ds.repo('materials').create({
    code: 'MAT-001',
    name: 'Calacatta Oro',
    family: 'marbre',
    origin: 'Italie',
    purchase_price_m2: 50_000,
    sale_price_m2: 90_000,
    cmup_m2: 45_000,
  });
  const location = await ds.repo('warehouses_locations').create({ code: 'CH-A1', name: 'Chevalet 1', type: 'chevalet' });
  // 5,4 m² déjà en stock à 45 000 / m²
  await ds.repo('slabs').create({
    code: 'TR-00010',
    material_id: material.id,
    lot: 'L1',
    length_mm: 3000,
    width_mm: 1800,
    thickness_mm: 20,
    area_m2: 5.4,
    location_id: location.id,
    unit_cost: 243_000,
  });
  return { supplier, material, location };
}

describe('Achats → stock', () => {
  it('réceptionne en deux fois, crée les tranches, les mouvements, le CMUP puis paie la facture', async () => {
    const { supplier, material, location } = await fixtures();
    const purchases = createPurchaseActions(ds);
    const po = await purchases.createOrder({
      supplier_id: supplier.id,
      order_date: '2026-12-01',
      expected_date: '2027-01-15',
      status: 'envoye',
      container_number: 'MSCU1234567',
      customs_status: 'en_transit',
      notes: null,
      freight_cost: 50_000,
      customs_cost: 50_000,
      other_costs: 0,
      lines: [
        { material_id: material.id, consumable_id: null, description: 'Calacatta 2 cm', quantity: 21.6, unit: 'm2', unit_price: 50_000 },
      ],
    });
    expect(po.number).toBe('BC-2026-0001');
    expect(po.total).toBe(1_080_000 + 100_000);

    // Réception partielle : 2 tranches sur 4
    const r1 = await purchases.receive(
      po,
      [{ po_line_id: (await ds.repo('po_lines').list())[0]!.id, slab_count: 2, length_mm: 3000, width_mm: 1800, thickness_mm: 20, location_id: location.id }],
      { receivedAt: '2027-01-10' },
    );
    expect(r1.plan.isPartial).toBe(true);
    let current = await ds.repo('purchase_orders').getOrThrow(po.id);
    expect(current.status).toBe('partiellement_recu');
    expect(current.customs_status).toBe('dedouane');

    const slabs = await ds.repo('slabs').list({ where: { material_id: material.id }, orderBy: { field: 'code' } });
    expect(slabs.map((s) => s.code)).toEqual(['TR-00010', 'TR-00011', 'TR-00012']);
    // coût de revient = (1 080 000 + 100 000) / 21,6 = 54 630 / m²
    expect(slabs[1]!.unit_cost).toBe(Math.round(5.4 * 54_630));
    expect(slabs[1]!.lot).toBe(po.number);

    const movements = await ds.repo('stock_movements').list({ where: { type: 'entree' } });
    expect(movements).toHaveLength(2);
    expect(movements[0]!.reference).toBe(po.number);

    // CMUP = (5,4 × 45 000 + 10,8 × 54 630) / 16,2 = 51 420
    expect((await ds.repo('materials').getOrThrow(material.id)).cmup_m2).toBe(51_420);

    // Solde
    const line = (await ds.repo('po_lines').list())[0]!;
    expect(line.received_quantity).toBe(10.8);
    await purchases.receive(current, [
      { po_line_id: line.id, slab_count: 2, length_mm: 3000, width_mm: 1800, thickness_mm: 20, location_id: null },
    ]);
    current = await ds.repo('purchase_orders').getOrThrow(po.id);
    expect(current.status).toBe('recu');
    expect(await ds.repo('receptions').count()).toBe(2);

    // Facture → paiements
    const inv = await purchases.createInvoice(current, { number: 'CE-F881', issue_date: '2027-01-12' });
    expect(inv.due_date).toBe('2027-03-13');
    expect(inv.total).toBe(current.total);
    const p1 = await purchases.pay(inv, 500_000, '2027-01-20');
    expect(p1.status).toBe('partiellement_payee');
    const p2 = await purchases.pay(p1, p1.total - p1.amount_paid, '2027-02-01');
    expect(p2.status).toBe('payee');
  });

});
