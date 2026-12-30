import {
  buildLines,
  computeTotals,
  daysOverdue,
  edgeMl,
  expectedReminderLevel,
  finalInvoiceAmounts,
  invoiceBalance,
  lineTotal,
  partialInvoiceAmounts,
  pieceAreaM2,
  piecesSummary,
  statusAfterPayment,
  withWaste,
  type MaterialPrice,
  type PieceInput,
  type QuoteOptions,
} from './pricing';

const piece = (over: Partial<PieceInput> = {}): PieceInput => ({
  key: 'p1',
  kind: 'plan',
  label: 'Plan cuisine',
  material_id: 'm1',
  thickness_mm: 20,
  finish: 'poli',
  length_mm: 3000,
  width_mm: 650,
  quantity: 1,
  edge_sides: 'avant',
  edge_profile: 'droit',
  edge_price: 6500,
  cut_sink: 1,
  cut_hob: 1,
  cut_tap: 0,
  ...over,
});

const materials = new Map<string, MaterialPrice>([
  ['m1', { id: 'm1', name: 'Nero Marquina', sale_price_m2: 85000, cost_m2: 52000 }],
]);

const options: QuoteOptions = {
  waste_rate: 10,
  pose: true,
  pose_price_m2: 9000,
  transport: true,
  transport_price: 50000,
  discount: 0,
  tax_rate: 18,
};

describe('géométrie', () => {
  it('calcule les m² depuis des mm, × quantité, arrondi à 0,01', () => {
    expect(pieceAreaM2(3000, 650)).toBe(1.95);
    expect(pieceAreaM2(1200, 300, 14)).toBe(5.04);
    expect(pieceAreaM2(333, 333)).toBe(0.11);
    expect(pieceAreaM2(0, 600)).toBe(0);
    expect(pieceAreaM2(1000, 600, 0)).toBe(0);
  });

  it('calcule les ml de chant selon les côtés façonnés', () => {
    expect(edgeMl(3000, 650, 'aucun')).toBe(0);
    expect(edgeMl(3000, 650, 'avant')).toBe(3);
    expect(edgeMl(3000, 650, 'avant_cotes')).toBe(4.3);
    expect(edgeMl(3000, 650, 'tour')).toBe(7.3);
    expect(edgeMl(1200, 300, 'avant', 14)).toBe(16.8);
  });

  it('applique le coefficient de perte', () => {
    expect(withWaste(1.95, 10)).toBe(2.15);
    expect(withWaste(10, 0)).toBe(10);
    expect(withWaste(10, -5)).toBe(10);
  });

  it('cumule surface et ml des pièces', () => {
    expect(
      piecesSummary([
        piece(),
        piece({ key: 'p2', length_mm: 1000, width_mm: 600, edge_sides: 'tour' }),
      ]),
    ).toEqual({ area_m2: 2.55, edge_ml: 6.2 });
  });
});

describe('lignes et totaux', () => {
  it('arrondit le total de ligne au franc et applique la remise de ligne', () => {
    expect(lineTotal(2.15, 85000)).toBe(182750);
    expect(lineTotal(1.333, 1000)).toBe(1333);
    expect(lineTotal(10, 1000, 10)).toBe(9000);
  });

  it('génère matière, chant, découpes, pose et transport', () => {
    const lines = buildLines([piece()], options, materials);
    expect(lines.map((l) => l.kind)).toEqual([
      'matiere',
      'chant',
      'decoupe',
      'decoupe',
      'pose',
      'transport',
    ]);
    const [mat, chant, , , pose] = lines;
    expect(mat!.quantity).toBe(2.15); // 1,95 m² + 10 %
    expect(mat!.total).toBe(182750);
    expect(chant!.quantity).toBe(3);
    expect(chant!.total).toBe(19500);
    expect(pose!.quantity).toBe(1.95); // la pose se facture sur la surface nette
  });

  it('ignore une pièce sans matière connue ou sans dimension', () => {
    expect(buildLines([piece({ material_id: 'x' })], options, materials)).toHaveLength(1); // transport seul
    expect(
      buildLines([piece({ length_mm: 0 })], { ...options, transport: false }, materials),
    ).toHaveLength(0);
  });

  it('calcule HT, remise, TVA 18 %, TTC', () => {
    const lines = buildLines([piece()], options, materials);
    const t = computeTotals(lines, 10000, 18);
    // 182 750 + 19 500 + 15 000 + 15 000 + 17 550 + 50 000
    expect(t.subtotal).toBe(299800);
    expect(t.discount).toBe(10000);
    expect(t.net).toBe(289800);
    expect(t.tax_amount).toBe(52164);
    expect(t.total).toBe(341964);
  });

  it('borne la remise au sous-total et gère une TVA paramétrée', () => {
    const t = computeTotals([{ quantity: 1, unit: 'u', unit_cost: 0, total: 1000 }], 5000, 0);
    expect(t.discount).toBe(1000);
    expect(t.net).toBe(0);
    expect(t.total).toBe(0);
    expect(t.margin_rate).toBeNull();
  });

  it('calcule coût de revient et marge', () => {
    const lines = buildLines([piece()], options, materials);
    const t = computeTotals(lines, 0, 18);
    // matière 2,15 × 52 000 = 111 800 ; chant 3 × 2 600 = 7 800 ; découpes 2 × 4 950 ;
    // pose 1,95 × 4 500 = 8 775 ; transport 35 000
    expect(t.cost_total).toBe(111800 + 7800 + 9900 + 8775 + 35000);
    expect(t.margin).toBe(t.net - t.cost_total);
    expect(t.margin_rate).toBeCloseTo((t.margin / t.net) * 100, 6);
  });
});

describe('facturation', () => {
  it("calcule une facture d'acompte de 50 %", () => {
    expect(partialInvoiceAmounts(1_000_000, 50, 18)).toEqual({
      subtotal: 500000,
      tax_amount: 90000,
      total: 590000,
    });
  });

  it('la facture finale solde exactement la commande au franc près', () => {
    const order = { net_ht: 1_234_567, total_ttc: 1_456_789 };
    const acompte = partialInvoiceAmounts(order.net_ht, 30, 18);
    const situation = partialInvoiceAmounts(order.net_ht, 33, 18);
    const finale = finalInvoiceAmounts(order, [acompte, situation]);
    expect(acompte.subtotal + situation.subtotal + finale.subtotal).toBe(order.net_ht);
    expect(acompte.total + situation.total + finale.total).toBe(order.total_ttc);
    expect(finale.tax_amount).toBe(finale.total - finale.subtotal);
  });

  it('calcule le reste à payer et le statut', () => {
    const inv = { total: 100000, amount_paid: 40000, due_date: '2026-12-31' };
    expect(invoiceBalance(inv)).toBe(60000);
    expect(invoiceBalance(inv, 70000)).toBe(0);
    expect(statusAfterPayment(inv, 40000, 0, '2026-12-01')).toBe('partiellement_payee');
    expect(statusAfterPayment(inv, 40000, 0, '2027-01-05')).toBe('en_retard');
    expect(statusAfterPayment(inv, 100000, 0, '2027-01-05')).toBe('payee');
    expect(statusAfterPayment(inv, 60000, 40000, '2027-01-05')).toBe('payee');
    expect(statusAfterPayment(inv, 0, 0, '2026-12-01')).toBe('emise');
  });

  it('calcule les jours de retard et le niveau de relance gradué', () => {
    expect(daysOverdue('2026-12-01', '2026-12-21')).toBe(20);
    expect(daysOverdue('2026-12-30', '2026-12-21')).toBe(0);
    expect(expectedReminderLevel(20, [7, 15, 30, 60])).toBe(2);
    expect(expectedReminderLevel(3, [7, 15, 30, 60])).toBe(0);
    expect(expectedReminderLevel(90, [7, 15, 30, 60])).toBe(4);
  });
});
