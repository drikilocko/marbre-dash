import type {
  Attendance,
  Consumable,
  Installation,
  Invoice,
  Lead,
  Material,
  Order,
  Payment,
  Quote,
  QuoteLine,
  Slab,
} from '@/domain';
import {
  addDays,
  availableSlabsSeries,
  cashInByMonth,
  daysBetween,
  grossMarginByMonth,
  installationsIn,
  lastDelta,
  lowStockConsumables,
  lowStockMaterials,
  monthEnd,
  monthlyTarget,
  orderBacklogNow,
  orderBacklogSeries,
  overdueInvoices,
  presenceSeries,
  quotesToFollowUp,
  receivablesNow,
  receivablesSeries,
  revenueByMonth,
  salesByFamily,
  salesFunnel,
  stockValueSeries,
} from './kpis';

const base = {
  created_at: '2026-01-01T08:00:00.000Z',
  updated_at: '2026-01-01T08:00:00.000Z',
  created_by: null,
  deleted_at: null,
};
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const invoice = (p: Partial<Invoice>): Invoice =>
  ({
    ...base,
    id: id(),
    number: `FAC-${n}`,
    client_id: 'c1',
    order_id: null,
    project_id: null,
    type: 'finale',
    status: 'emise',
    issue_date: '2026-12-05',
    due_date: '2027-01-05',
    subtotal: 100_000,
    tax_rate: 18,
    tax_amount: 18_000,
    total: 118_000,
    amount_paid: 0,
    reminder_level: 0,
    notes: null,
    ...p,
  }) as Invoice;

const payment = (p: Partial<Payment>): Payment =>
  ({
    ...base,
    id: id(),
    invoice_id: null,
    client_id: 'c1',
    amount: 50_000,
    method: 'especes',
    paid_at: '2026-12-10',
    reference: null,
    cheque_due_date: null,
    cash_account_id: null,
    notes: null,
    ...p,
  }) as Payment;

const order = (p: Partial<Order>): Order =>
  ({
    ...base,
    id: id(),
    number: `CMD-${n}`,
    quote_id: null,
    client_id: 'c1',
    status: 'confirmee',
    order_date: '2026-11-10',
    expected_date: '2026-12-20',
    deposit_amount: 0,
    total: 1_000_000,
    notes: null,
    ...p,
  }) as Order;

const quote = (p: Partial<Quote>): Quote =>
  ({
    ...base,
    id: id(),
    number: `DEV-${n}`,
    client_id: 'c1',
    lead_id: null,
    version: 1,
    parent_quote_id: null,
    status: 'accepte',
    issue_date: '2026-12-01',
    valid_until: '2026-12-31',
    site_address: null,
    subtotal: 1_000_000,
    discount: 0,
    tax_rate: 18,
    tax_amount: 180_000,
    total: 1_180_000,
    cost_total: 600_000,
    waste_rate: 10,
    sales_rep_id: null,
    notes: null,
    ...p,
  }) as Quote;

const slab = (p: Partial<Slab>): Slab =>
  ({
    ...base,
    id: id(),
    code: `TR-${n}`,
    material_id: 'm1',
    block_id: null,
    lot: 'L1',
    length_mm: 3000,
    width_mm: 1800,
    thickness_mm: 20,
    area_m2: 5.4,
    finish: 'poli',
    location_id: null,
    status: 'disponible',
    reserved_project_id: null,
    unit_cost: 500_000,
    photo_url: null,
    received_at: '2026-06-01',
    ...p,
  }) as Slab;

const consumable = (p: Partial<Consumable>): Consumable =>
  ({
    ...base,
    id: id(),
    code: `CO-${n}`,
    name: 'Colle époxy',
    category: 'colle',
    unit: 'u',
    quantity: 10,
    alert_threshold: 5,
    unit_cost: 2_000,
    supplier_id: null,
    location_id: null,
    ...p,
  }) as Consumable;

const months = ['2026-10', '2026-11', '2026-12'];
const today = '2026-12-29';

describe('dates', () => {
  it('calcule fins de mois, ajouts et écarts de jours', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2026-12')).toBe('2026-12-31');
    expect(addDays('2026-12-29', 5)).toBe('2027-01-03');
    expect(daysBetween('2026-12-01', '2026-12-29')).toBe(28);
  });

  it('variation des deux derniers points (null si base nulle)', () => {
    expect(lastDelta([100, 200])).toBe(100);
    expect(lastDelta([0, 200])).toBeNull();
    expect(lastDelta([5])).toBeNull();
  });
});

describe('ventes et trésorerie', () => {
  it('CA facturé HT par mois, sans brouillons, annulées ni avoirs', () => {
    const rows = [
      invoice({ issue_date: '2026-11-03', subtotal: 200_000 }),
      invoice({ issue_date: '2026-12-02', subtotal: 300_000 }),
      invoice({ issue_date: '2026-12-15', subtotal: 50_000, type: 'acompte' }),
      invoice({ issue_date: '2026-12-15', subtotal: 999, status: 'brouillon' }),
      invoice({ issue_date: '2026-12-15', subtotal: 999, status: 'annulee' }),
      invoice({ issue_date: '2026-12-15', subtotal: 999, type: 'avoir' }),
      invoice({ issue_date: '2025-12-15', subtotal: 999 }),
    ];
    expect(revenueByMonth(rows, months)).toEqual([0, 200_000, 350_000]);
  });

  it('encaissements par mois', () => {
    const rows = [
      payment({ paid_at: '2026-10-31', amount: 10 }),
      payment({ paid_at: '2026-12-01', amount: 20 }),
      payment({ paid_at: '2026-12-31', amount: 30 }),
    ];
    expect(cashInByMonth(rows, months)).toEqual([10, 0, 50]);
  });

  it('créances : reste à payer des factures émises, historique par les paiements', () => {
    const a = invoice({
      issue_date: '2026-10-10',
      total: 100_000,
      amount_paid: 100_000,
      status: 'payee',
    });
    const b = invoice({
      issue_date: '2026-11-10',
      total: 200_000,
      amount_paid: 50_000,
      status: 'partiellement_payee',
    });
    const c = invoice({ issue_date: '2026-12-10', total: 80_000, status: 'brouillon' });
    const pays = [
      payment({ invoice_id: a.id, paid_at: '2026-11-05', amount: 100_000 }),
      payment({ invoice_id: b.id, paid_at: '2026-12-03', amount: 50_000 }),
    ];
    expect(receivablesNow([a, b, c])).toBe(150_000);
    // oct : a dû (100 000) ; nov : a payée, b dû (200 000) ; déc : instantané (150 000)
    expect(receivablesSeries([a, b, c], pays, months)).toEqual([100_000, 200_000, 150_000]);
    // Sans accès aux paiements : on se rabat sur amount_paid
    expect(receivablesSeries([a, b, c], null, months)).toEqual([0, 150_000, 150_000]);
  });

  it('carnet de commandes : commandes ouvertes, estimation historique', () => {
    const open = order({ order_date: '2026-11-10', total: 1_000_000, status: 'en_production' });
    const done = order({
      order_date: '2026-10-05',
      expected_date: '2026-11-20',
      total: 400_000,
      status: 'posee',
    });
    const cancelled = order({ order_date: '2026-10-05', total: 9_999, status: 'annulee' });
    expect(orderBacklogNow([open, done, cancelled])).toBe(1_000_000);
    expect(orderBacklogSeries([open, done, cancelled], months)).toEqual([
      400_000, 1_000_000, 1_000_000,
    ]);
  });

  it('marge brute des devis acceptés (HT net − coût)', () => {
    const rows = [
      quote({
        issue_date: '2026-12-01',
        subtotal: 1_000_000,
        discount: 100_000,
        cost_total: 500_000,
      }),
      quote({ issue_date: '2026-12-02', status: 'envoye', cost_total: 1 }),
      quote({ issue_date: '2026-11-02', subtotal: 500_000, cost_total: 400_000 }),
    ];
    const { margin, rate } = grossMarginByMonth(rows, months);
    expect(margin).toEqual([0, 100_000, 400_000]);
    expect(rate[0]).toBeNull();
    expect(rate[2]).toBeCloseTo(44.44, 1);
  });

  it('objectif : paramétré sinon moyenne des mois passés + 10 %', () => {
    expect(monthlyTarget([1, 2, 3], 5_000_000)).toBe(5_000_000);
    expect(monthlyTarget([1, 2, 3], { amount: 7_000_000 })).toBe(7_000_000);
    expect(monthlyTarget([10_000_000, 12_000_000, 0])).toBe(12_100_000);
    expect(monthlyTarget([0, 0])).toBe(0);
  });
});

describe('stock', () => {
  it('surface et valeur en stock, avec sorties datées par la dernière modification', () => {
    const avail = slab({ received_at: '2026-11-15', area_m2: 5, unit_cost: 100 });
    const sold = slab({
      status: 'vendue',
      received_at: '2026-09-01',
      updated_at: '2026-11-20T10:00:00.000Z',
      area_m2: 3,
      unit_cost: 50,
    });
    const reserved = slab({
      status: 'reservee',
      received_at: '2026-09-01',
      area_m2: 2,
      unit_cost: 30,
    });
    const slabsRes = availableSlabsSeries([avail, sold, reserved], months);
    expect(slabsRes.area).toBe(5);
    expect(slabsRes.count).toBe(1);
    // oct : la vendue était encore disponible (3 m²) ; nov : disponible (5 m²) ; déc : 5 m²
    expect(slabsRes.series).toEqual([3, 5, 5]);

    const value = stockValueSeries(
      [avail, sold, reserved],
      [consumable({ quantity: 2, unit_cost: 10 })],
      months,
    );
    expect(value.value).toBe(100 + 30 + 20);
    expect(value.series).toEqual([50 + 30 + 20, 100 + 30 + 20, 150]);
  });

  it('alertes de stock bas', () => {
    const low = consumable({ name: 'Disque', quantity: 1, alert_threshold: 4 });
    const ok = consumable({ quantity: 10, alert_threshold: 4 });
    const noThreshold = consumable({ quantity: 0, alert_threshold: 0 });
    expect(lowStockConsumables([ok, low, noThreshold]).map((c) => c.name)).toEqual(['Disque']);

    const mat = {
      ...base,
      id: 'm1',
      name: 'Nero Marquina',
      is_active: true,
      min_stock_m2: 20,
    } as Material;
    const mat2 = {
      ...base,
      id: 'm2',
      name: 'Carrare',
      is_active: true,
      min_stock_m2: 1,
    } as Material;
    const res = lowStockMaterials(
      [mat, mat2],
      [slab({ material_id: 'm1', area_m2: 5.4 }), slab({ material_id: 'm2', area_m2: 5.4 })],
    );
    expect(res).toHaveLength(1);
    expect(res[0]!.available).toBe(5.4);
  });
});

describe('RH et listes', () => {
  it('présences des dernières journées pointées', () => {
    const att = (work_date: string, status: Attendance['status']) =>
      ({ ...base, id: id(), employee_id: id(), work_date, status }) as Attendance;
    const rows = [
      att('2026-12-27', 'present'),
      att('2026-12-27', 'absent'),
      att('2026-12-28', 'present'),
      att('2026-12-28', 'retard'),
      att('2026-12-29', 'present'),
      att('2026-12-30', 'present'),
    ];
    expect(presenceSeries(rows, today)).toEqual({
      today: 1,
      dates: ['2026-12-27', '2026-12-28', '2026-12-29'],
      series: [1, 2, 1],
    });
  });

  it('devis à relancer et factures en retard', () => {
    const old = quote({ status: 'envoye', issue_date: '2026-12-01' });
    const recent = quote({ status: 'envoye', issue_date: '2026-12-26' });
    expect(quotesToFollowUp([recent, old], today).map((x) => x.quote.id)).toEqual([old.id]);

    const late = invoice({ due_date: '2026-12-01', total: 100, amount_paid: 40 });
    const paid = invoice({ due_date: '2026-12-01', status: 'payee', total: 100, amount_paid: 100 });
    const notDue = invoice({ due_date: '2027-01-10' });
    const res = overdueInvoices([late, paid, notDue], today);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ daysLate: 28, due: 60 });
  });

  it('poses de la semaine, hors reportées', () => {
    const inst = (scheduled_date: string, status: Installation['status'] = 'planifiee') =>
      ({
        ...base,
        id: id(),
        project_id: 'p',
        scheduled_date,
        status,
        start_time: null,
      }) as Installation;
    const res = installationsIn(
      [inst('2027-01-02'), inst('2026-12-28'), inst('2026-12-30', 'reportee'), inst('2027-01-05')],
      { from: '2026-12-28', to: '2027-01-03' },
    );
    expect(res.map((i) => i.scheduled_date)).toEqual(['2026-12-28', '2027-01-02']);
  });
});

describe('analyses', () => {
  const range = { from: '2026-01-01', to: '2026-12-31' };

  it("entonnoir commercial, étapes masquées selon l'accès", () => {
    const leads = [
      { ...base, id: id(), created_at: '2026-05-01T00:00:00Z', estimated_amount: 100 },
      { ...base, id: id(), created_at: '2025-05-01T00:00:00Z', estimated_amount: 100 },
    ] as Lead[];
    const steps = salesFunnel(
      {
        leads,
        quotes: [quote({ issue_date: '2026-05-02' }), quote({ status: 'brouillon' })],
        orders: [order({ order_date: '2026-05-03' })],
        invoices: null,
      },
      range,
    );
    expect(steps.map((s) => [s.id, s.count])).toEqual([
      ['leads', 1],
      ['quotes', 1],
      ['orders', 1],
    ]);
  });

  it('ventes de matière par famille', () => {
    const q1 = quote({ issue_date: '2026-06-01' });
    const q2 = quote({ issue_date: '2026-06-01', status: 'refuse' });
    const line = (
      quote_id: string,
      material_id: string | null,
      total: number,
      kind: QuoteLine['kind'] = 'matiere',
    ) => ({ ...base, id: id(), quote_id, material_id, total, kind }) as QuoteLine;
    const mats = [
      { ...base, id: 'm1', family: 'marbre' },
      { ...base, id: 'm2', family: 'granit' },
    ] as Material[];
    const res = salesByFamily(
      [q1, q2],
      [
        line(q1.id, 'm1', 300),
        line(q1.id, 'm2', 100),
        line(q1.id, 'm1', 999, 'pose'),
        line(q2.id, 'm1', 999),
      ],
      mats,
      range,
    );
    expect(res.map((s) => [s.label, s.amount, s.share])).toEqual([
      ['Marbre', 300, 75],
      ['Granit', 100, 25],
    ]);
  });
});
