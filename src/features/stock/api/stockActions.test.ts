import { getDataRuntime, readConfig, type DataRuntime, type DataSource } from '@/data';
import { resetDataRuntime } from '@/data/datasource';
import { createStockActions } from './useStockActions';

/** Actions du stock sur la base locale : réservation / libération, consommables. */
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

describe('Actions du stock', () => {
  it('une tranche réservée disparaît du disponible, puis est libérée', async () => {
    await fixtures();
    const stock = createStockActions(ds);
    const project = '00000000-0000-4000-8000-000000000001';
    const slab = (await ds.repo('slabs').list())[0]!;
    expect(await ds.repo('slabs').count({ where: { status: 'disponible' } })).toBe(1);
    const reserved = await stock.reserveSlab(slab, project);
    expect(reserved.status).toBe('reservee');
    expect(await ds.repo('slabs').count({ where: { status: 'disponible' } })).toBe(0);
    await expect(stock.reserveSlab(reserved, project)).rejects.toThrow();


    // Libération : retour au disponible
    const released = await stock.releaseSlab(await ds.repo('slabs').getOrThrow(slab.id));
    expect(released.status).toBe('disponible');
    expect(released.reserved_project_id).toBeNull();
  });

  it('sortie de consommable refusée au-delà du stock, CMUP à l’entrée', async () => {
    const stock = createStockActions(ds);
    const colle = await ds.repo('consumables').create({
      code: 'CON-001',
      name: 'Colle époxy',
      category: 'colle',
      unit: 'u',
      quantity: 4,
      alert_threshold: 5,
      unit_cost: 10_000,
    });
    const in1 = await stock.consumableMovement(colle, 'entree', 4, null, 12_000);
    expect(in1.quantity).toBe(8);
    expect(in1.unit_cost).toBe(11_000);
    await expect(stock.consumableMovement(in1, 'sortie', 9)).rejects.toThrow(/Stock insuffisant/);
    const adjusted = await stock.consumableInventory([{ item: in1, counted: 7 }]);
    expect(adjusted).toBe(1);
    expect((await ds.repo('consumables').getOrThrow(colle.id)).quantity).toBe(7);
  });
});
