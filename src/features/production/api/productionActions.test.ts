import { getDataRuntime, readConfig, type DataRuntime, type DataSource } from '@/data';
import { resetDataRuntime } from '@/data/datasource';
import { nestPieces } from './productionLogic';
import { createProductionActions } from './useProductionActions';

/** Actions de l'atelier sur la base locale : calepinage, pointage. */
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

describe("Actions de l'atelier", () => {
  it('valide un calepinage : tranche en découpe et chutes créées', async () => {
    const { material, location } = await fixtures();
    const project = '00000000-0000-4000-8000-000000000001';
    const slab = (await ds.repo('slabs').list())[0]!;
    const plan = nestPieces(
      [{ id: 'p', label: 'Plan', length_mm: 2400, width_mm: 650, quantity: 1 }],
      [{ id: slab.id, code: slab.code, length_mm: slab.length_mm, width_mm: slab.width_mm }],
      { kerf: 0 },
    );
    const res = await createProductionActions(ds).applyNesting(plan, { projectId: project, locationId: location.id });
    expect(res.offcuts.map((o) => o.code)).toEqual(['CH-0001', 'CH-0002']);
    expect(res.offcuts.every((o) => o.material_id === material.id && o.thickness_mm === 20)).toBe(true);
    const after = await ds.repo('slabs').getOrThrow(slab.id);
    expect(after.status).toBe('en_decoupe');
    expect(after.reserved_project_id).toBe(project);
    expect(await ds.repo('stock_movements').count({ where: { item_type: 'offcut' } })).toBe(2);
  });
  it('pointage : démarrer, pause, terminer → temps pointés et statut de l’OF', async () => {
    const actions = createProductionActions(ds);
    const operator = '00000000-0000-4000-8000-0000000000aa';
    const wo = await actions.createWorkOrder({
      priority: 'haute',
      planned_start: '2026-12-29',
      planned_end: '2027-01-08',
      types: ['debitage', 'polissage'],
    });
    expect(wo.number).toBe('OF-2026-0001');
    let [op] = await ds.repo('operations').list({ where: { work_order_id: wo.id }, orderBy: { field: 'sequence' } });
    op = await actions.start(op!, operator);
    expect((await ds.repo('work_orders').getOrThrow(wo.id)).status).toBe('en_cours');
    // On simule 30 minutes de travail.
    op = await ds.repo('operations').update(op.id, { started_at: new Date(Date.now() - 30 * 60_000).toISOString() });
    op = await actions.pause(op);
    expect(op.actual_minutes).toBe(30);
    expect((await ds.repo('work_orders').getOrThrow(wo.id)).status).toBe('en_pause');
    op = await actions.start(op, operator);
    op = await ds.repo('operations').update(op.id, { started_at: new Date(Date.now() - 15 * 60_000).toISOString() });
    op = await actions.finish(op);
    expect(op.status).toBe('termine');
    expect(op.actual_minutes).toBe(45);
    const entries = await ds.repo('time_entries').list({ where: { operation_id: op.id } });
    expect(entries.map((e) => e.minutes).sort()).toEqual([15, 30]);
    const [, last] = await ds.repo('operations').list({ where: { work_order_id: wo.id }, orderBy: { field: 'sequence' } });
    await actions.finish(last!);
    const done = await ds.repo('work_orders').getOrThrow(wo.id);
    expect(done.status).toBe('termine');
    expect(done.actual_end).not.toBeNull();
  });
});
