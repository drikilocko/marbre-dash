import {
  absenteeism,
  invoicedRevenue,
  materialYield,
  payrollToRevenue,
  productivity,
  quoteConversion,
  quoteToInstallDelay,
  topClients,
  topMaterials,
} from './analytics';

const range = { from: '2026-12-01', to: '2026-12-31' };

describe('analyses', () => {
  it('rendement matière et taux de chute', () => {
    const y = materialYield(
      [
        { id: 's1', status: 'vendue', area_m2: 5, material_id: 'm1' },
        { id: 's2', status: 'en_decoupe', area_m2: 5, material_id: 'm1' },
        { id: 's3', status: 'rebut', area_m2: 2, material_id: 'm2' },
        { id: 's4', status: 'disponible', area_m2: 5, material_id: 'm1' },
      ],
      [
        { slab_id: 's1', area_m2: 0.6, status: 'disponible' },
        { slab_id: 's2', area_m2: 0.6, status: 'utilisee' },
        { slab_id: 's4', area_m2: 1, status: 'disponible' },
      ],
    );
    expect(y.consumedM2).toBe(12);
    expect(y.offcutM2).toBe(1.2);
    expect(y.scrapM2).toBe(2);
    expect(y.wasteRate).toBeCloseTo((3.2 / 12) * 100);
    expect(y.yieldRate).toBeCloseTo(100 - (3.2 / 12) * 100);
    expect(y.offcutReuseRate).toBeCloseTo(50);
    expect(materialYield([], []).wasteRate).toBeNull();
    expect(materialYield([{ id: 's3', status: 'rebut', area_m2: 2, material_id: 'm2' }], [], 'm1').consumedM2).toBe(0);
  });

  it('taux de transformation des devis', () => {
    const c = quoteConversion(
      [
        { status: 'accepte', issue_date: '2026-12-02', total: 100 },
        { status: 'refuse', issue_date: '2026-12-03', total: 50 },
        { status: 'envoye', issue_date: '2026-12-04', total: 70 },
        { status: 'accepte', issue_date: '2026-12-05', total: 30 },
        { status: 'brouillon', issue_date: '2026-12-05', total: 30 },
        { status: 'accepte', issue_date: '2026-10-05', total: 30 },
      ],
      range,
    );
    expect(c).toEqual({ sent: 4, accepted: 2, refused: 1, rate: 50, acceptedAmount: 130 });
  });

  it('délai moyen et médian devis → pose', () => {
    const d = quoteToInstallDelay(
      [
        { id: 'p1', quote_id: 'q1' },
        { id: 'p2', quote_id: 'q2' },
        { id: 'p3', quote_id: null },
      ],
      [
        { id: 'q1', issue_date: '2026-11-01' },
        { id: 'q2', issue_date: '2026-11-21' },
      ],
      [
        { project_id: 'p1', scheduled_date: '2026-12-11', status: 'terminee' },
        { project_id: 'p1', scheduled_date: '2026-12-01', status: 'terminee' },
        { project_id: 'p2', scheduled_date: '2026-12-11', status: 'terminee' },
        { project_id: 'p3', scheduled_date: '2026-12-11', status: 'terminee' },
      ],
      range,
    );
    expect(d.samples).toEqual([20, 30]);
    expect(d.average).toBe(25);
    expect(d.median).toBe(25);
  });

  it('top clients et top matières', () => {
    const clients = topClients(
      [
        { client_id: 'a', type: 'finale', status: 'payee', issue_date: '2026-12-02', subtotal: 300 },
        { client_id: 'a', type: 'avoir', status: 'emise', issue_date: '2026-12-03', subtotal: 100 },
        { client_id: 'b', type: 'finale', status: 'emise', issue_date: '2026-12-04', subtotal: 600 },
        { client_id: 'c', type: 'finale', status: 'annulee', issue_date: '2026-12-04', subtotal: 900 },
      ],
      range,
      (k) => k.toUpperCase(),
    );
    expect(clients.map((r) => [r.label, r.value])).toEqual([
      ['B', 600],
      ['A', 200],
    ]);
    expect(clients[0]!.share).toBeCloseTo(75);

    const mats = topMaterials(
      [{ id: 'q', status: 'accepte', issue_date: '2026-12-02' }],
      [
        { quote_id: 'q', material_id: 'm', quantity: 3.5, unit: 'm2', total: 350 },
        { quote_id: 'q', material_id: 'm', quantity: 2, unit: 'ml', total: 40 },
      ],
      range,
      () => 'Nero Marquina',
    );
    expect(mats[0]).toMatchObject({ label: 'Nero Marquina', value: 390, quantity: 3.5 });
  });

  it('absentéisme et masse salariale / CA', () => {
    const a = absenteeism(
      [
        { employee_id: 'e', work_date: '2026-12-01', status: 'present', late_minutes: 0 },
        { employee_id: 'e', work_date: '2026-12-02', status: 'absent', late_minutes: 0 },
        { employee_id: 'e', work_date: '2026-12-03', status: 'retard', late_minutes: 15 },
        { employee_id: 'e', work_date: '2026-12-04', status: 'conge', late_minutes: 0 },
        { employee_id: 'f', work_date: '2026-12-04', status: 'present', late_minutes: 0 },
      ],
      range,
    );
    expect(a).toMatchObject({ expected: 4, absent: 1, late: 1, rate: 25 });
    expect(absenteeism([{ employee_id: 'f', work_date: '2026-12-04', status: 'present', late_minutes: 0 }], range, 'e').rate).toBeNull();
    const revenue = invoicedRevenue([{ type: 'finale', status: 'payee', issue_date: '2026-12-02', subtotal: 10_000_000 }], range);
    expect(payrollToRevenue([{ period: '2026-12', total_gross: 2_000_000, total_employer_charges: 350_000 }], revenue, range).rate).toBeCloseTo(23.5);
  });

  it('productivité par opérateur', () => {
    const rows = productivity(
      [
        { operator_id: 'o1', machine_id: 'cnc', status: 'termine', planned_minutes: 60, actual_minutes: 50, finished_at: '2026-12-02T10:00:00Z' },
        { operator_id: 'o1', machine_id: 'cnc', status: 'termine', planned_minutes: 60, actual_minutes: 70, finished_at: '2026-12-03T10:00:00Z' },
        { operator_id: 'o2', machine_id: 'pont', status: 'en_cours', planned_minutes: 60, actual_minutes: null, finished_at: null },
      ],
      'operator',
      range,
      (k) => k,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ operations: 2, plannedMinutes: 120, actualMinutes: 120, efficiency: 100 });
  });
});
