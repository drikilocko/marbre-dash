import { buildForecast, payableEvents, payrollEvents, receivableEvents, recurringExpenseEvents, weeklyFlows } from './forecast';
import { computePnl, marginsByMaterial } from './pnl';
import {
  buildJournal,
  DEFAULT_SYSCOHADA_MAPPING,
  journalToCsv,
  journalTotals,
  mergeMapping,
} from './syscohada';
import { recomputeBalance } from './treasury';

const TODAY = '2026-12-29';

describe('prévision de trésorerie 90 jours', () => {
  it('projette le solde jour par jour et repère le point bas', () => {
    const f = buildForecast({
      startBalance: 1_000_000,
      today: TODAY,
      events: [
        { date: '2027-01-05', amount: -1_500_000, label: 'Fournisseur', source: 'facture_fournisseur' },
        { date: '2027-01-20', amount: 2_000_000, label: 'Client', source: 'facture_client' },
        { date: '2027-06-01', amount: 9_999_999, label: 'Hors horizon', source: 'facture_client' },
      ],
    });
    expect(f.points).toHaveLength(90);
    expect(f.points[0]!.date).toBe(TODAY);
    expect(f.minBalance).toBe(-500_000);
    expect(f.minDate).toBe('2027-01-05');
    expect(f.firstNegativeDate).toBe('2027-01-05');
    expect(f.endBalance).toBe(1_500_000);
    expect(f.totalIn).toBe(2_000_000);
    expect(f.totalOut).toBe(1_500_000);
    expect(f.events).toHaveLength(2);
  });

  it('compte les échéances dépassées le jour même', () => {
    const f = buildForecast({ startBalance: 0, today: TODAY, events: payableEvents([{ number: 'FF-1', status: 'en_retard', due_date: '2026-12-01', total: 300_000, amount_paid: 100_000 }]) });
    expect(f.points[0]!.outflow).toBe(200_000);
    expect(f.events[0]!.originalDate).toBe('2026-12-01');
  });

  it('reporte les créances en retard et ignore avoirs, brouillons et factures soldées', () => {
    const ev = receivableEvents(
      [
        { number: 'F1', type: 'finale', status: 'emise', due_date: '2027-01-15', total: 500_000, amount_paid: 0 },
        { number: 'F2', type: 'finale', status: 'en_retard', due_date: '2026-11-30', total: 400_000, amount_paid: 100_000 },
        { number: 'F3', type: 'finale', status: 'payee', due_date: '2027-01-15', total: 100_000, amount_paid: 100_000 },
        { number: 'AV', type: 'avoir', status: 'emise', due_date: '2027-01-15', total: 50_000, amount_paid: 0 },
        { number: 'B', type: 'finale', status: 'brouillon', due_date: '2027-01-15', total: 50_000, amount_paid: 0 },
      ],
      TODAY,
    );
    expect(ev).toHaveLength(2);
    expect(ev[1]).toMatchObject({ date: '2027-01-05', amount: 300_000, originalDate: '2026-11-30' });
    expect(receivableEvents([{ number: 'F2', type: 'finale', status: 'en_retard', due_date: '2026-11-30', total: 1, amount_paid: 0 }], TODAY, { includeOverdue: false })).toHaveLength(0);
  });

  it('projette les charges récurrentes à partir de la moyenne des 3 derniers mois', () => {
    const ev = recurringExpenseEvents(
      [
        { category: 'loyer', amount: 600_000, expense_date: '2026-09-01' },
        { category: 'loyer', amount: 600_000, expense_date: '2026-10-01' },
        { category: 'loyer', amount: 600_000, expense_date: '2026-11-01' },
        { category: 'energie', amount: 300_000, expense_date: '2026-11-08' },
        { category: 'loyer', amount: 600_000, expense_date: '2026-12-01' }, // mois courant : exclu de la moyenne
      ],
      TODAY,
    );
    const rent = ev.filter((e) => e.label.startsWith('loyer'));
    expect(rent.map((e) => e.date)).toEqual(['2027-01-01', '2027-02-01', '2027-03-01']);
    expect(rent[0]!.amount).toBe(-600_000);
    expect(ev.find((e) => e.label.startsWith('energie'))!.amount).toBe(-100_000);
  });

  it('reproduit la dernière paie : salaires en fin de mois, charges le 15', () => {
    const ev = payrollEvents([{ period: '2026-11', total_gross: 5_000_000, total_net: 4_200_000, total_employer_charges: 875_000, status: 'paye' }], TODAY);
    const pay = ev.filter((e) => e.source === 'paie').map((e) => e.date);
    expect(pay).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    const charges = ev.filter((e) => e.source === 'charges_sociales');
    expect(charges[0]).toMatchObject({ date: '2027-01-15', amount: -(875_000 + 800_000) });
  });

  it('regroupe les flux par semaine', () => {
    const f = buildForecast({ startBalance: 0, today: TODAY, days: 14, events: [{ date: '2026-12-30', amount: 10, label: '', source: 'facture_client' }, { date: '2027-01-06', amount: -4, label: '', source: 'paie' }] });
    expect(weeklyFlows(f.points)).toEqual([
      { week: TODAY, inflow: 10, outflow: 0 },
      { week: '2027-01-05', inflow: 0, outflow: 4 },
    ]);
  });
});

describe('export comptable SYSCOHADA', () => {
  const accounts = [
    { id: 'caisse', type: 'caisse' as const },
    { id: 'bq', type: 'banque' as const },
  ];
  const expenses = [
    { id: 'e1', category: 'loyer' as const, syscohada_account: null },
    { id: 'e2', category: 'energie' as const, syscohada_account: '6052' },
  ];
  const tx = (o: Partial<Parameters<typeof buildJournal>[0][number]>) => ({
    id: 'tx-0000000001',
    cash_account_id: 'bq',
    type: 'decaissement' as const,
    amount: 100_000,
    occurred_at: '2026-12-10',
    label: 'Mouvement',
    category: null,
    reference: null,
    payment_id: null,
    expense_id: null,
    supplier_invoice_id: null,
    counterpart_account_id: null,
    ...o,
  });

  it('produit une écriture équilibrée par mouvement avec les bons comptes', () => {
    const lines = buildJournal(
      [
        tx({ id: 'a', type: 'encaissement', amount: 500_000, payment_id: 'p1', label: 'Encaissement client', reference: 'CHQ 123' }),
        tx({ id: 'b', expense_id: 'e1', amount: 650_000, label: 'Loyer', occurred_at: '2026-12-01' }),
        tx({ id: 'c', expense_id: 'e2', amount: 400_000, cash_account_id: 'caisse' }),
        tx({ id: 'd', supplier_invoice_id: 's1', amount: 1_000_000 }),
        tx({ id: 'e', category: 'salaires', amount: 3_000_000 }),
        tx({ id: 'f', type: 'virement_interne', counterpart_account_id: 'caisse', amount: 200_000 }),
        tx({ id: 'g', category: 'inconnue', amount: 5_000 }),
      ],
      accounts,
      expenses,
      DEFAULT_SYSCOHADA_MAPPING,
    );
    expect(lines).toHaveLength(14);
    expect(journalTotals(lines).balanced).toBe(true);
    const loyer = lines.filter((l) => l.label === 'Loyer');
    expect(loyer[0]).toMatchObject({ date: '2026-12-01', journal: 'BQ', account: '622', debit: 650_000 });
    expect(loyer[1]).toMatchObject({ account: '521', credit: 650_000 });
    const enc = lines.filter((l) => l.piece === 'CHQ 123');
    expect(enc.map((l) => [l.account, l.debit, l.credit])).toEqual([
      ['521', 500_000, 0],
      ['411', 0, 500_000],
    ]);
    expect(lines.find((l) => l.debit === 400_000)).toMatchObject({ account: '6052' });
    expect(lines.find((l) => l.credit === 400_000)).toMatchObject({ account: '571', journal: 'CA' });
    expect(lines.find((l) => l.debit === 1_000_000)!.account).toBe('401');
    expect(lines.find((l) => l.debit === 3_000_000)!.account).toBe('422');
    expect(lines.find((l) => l.debit === 200_000)!.account).toBe('571');
    expect(lines.find((l) => l.debit === 5_000)!.account).toBe('471');
  });

  it('applique la correspondance paramétrée (compte précis, catégorie, journal)', () => {
    const mapping = mergeMapping({ accountOverrides: { bq: '5211' }, categories: { loyer: '6222' }, journals: { banque: 'ORA' } });
    const lines = buildJournal([tx({ expense_id: 'e1' })], accounts, expenses, mapping);
    expect(lines.map((l) => [l.journal, l.account])).toEqual([
      ['ORA', '6222'],
      ['ORA', '5211'],
    ]);
    expect(mapping.categories.eau).toBe('605');
  });

  it('rejette une correspondance invalide et revient aux défauts', () => {
    expect(mergeMapping({ clients: 'abc' })).toEqual(DEFAULT_SYSCOHADA_MAPPING);
    expect(mergeMapping(null)).toEqual(DEFAULT_SYSCOHADA_MAPPING);
  });

  it('exporte en CSV « ; » avec BOM, dates françaises et échappement', () => {
    const csv = journalToCsv(buildJournal([tx({ label: 'Achat "disques"; meules' })], accounts, expenses, DEFAULT_SYSCOHADA_MAPPING));
    expect(csv.startsWith('\uFEFFDate;Journal;N° pièce;Compte;Libellé;Débit;Crédit\r\n')).toBe(true);
    const rows = csv.trim().split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toBe('10/12/2026;BQ;MVT-TX-00000;471;"Achat ""disques""; meules";100000;');
  });
});

describe('compte de résultat et marges', () => {
  const range = { from: '2026-12-01', to: '2026-12-31' };
  it('calcule le résultat simplifié', () => {
    const p = computePnl(
      {
        invoices: [
          { type: 'finale', status: 'payee', issue_date: '2026-12-05', subtotal: 10_000_000 },
          { type: 'avoir', status: 'emise', issue_date: '2026-12-06', subtotal: 500_000 },
          { type: 'finale', status: 'brouillon', issue_date: '2026-12-07', subtotal: 9_000_000 },
          { type: 'finale', status: 'emise', issue_date: '2026-11-07', subtotal: 9_000_000 },
        ],
        supplierInvoices: [{ issue_date: '2026-12-02', total: 2_360_000 }],
        expenses: [
          { category: 'loyer', amount: 650_000, expense_date: '2026-12-01' },
          { category: 'impots_taxes', amount: 300_000, expense_date: '2026-12-15' },
        ],
        payrollRuns: [{ period: '2026-12', total_gross: 3_000_000, total_employer_charges: 525_000 }],
      },
      range,
    );
    expect(p.revenue).toBe(9_500_000);
    expect(p.purchases).toBe(2_000_000);
    expect(p.grossMargin).toBe(7_500_000);
    expect(p.externalCharges).toBe(650_000);
    expect(p.result).toBe(7_500_000 - 650_000 - 300_000 - 3_525_000);
  });

  it('calcule la marge par matière sur les devis acceptés', () => {
    const rows = marginsByMaterial(
      [
        { id: 'q1', status: 'accepte', issue_date: '2026-12-02' },
        { id: 'q2', status: 'refuse', issue_date: '2026-12-02' },
      ],
      [
        { quote_id: 'q1', material_id: 'm1', quantity: 10, unit_cost: 40_000, total: 700_000 },
        { quote_id: 'q2', material_id: 'm1', quantity: 10, unit_cost: 40_000, total: 700_000 },
        { quote_id: 'q1', material_id: null, quantity: 1, unit_cost: 0, total: 50_000 },
      ],
      range,
      () => 'Calacatta',
    );
    expect(rows).toEqual([{ key: 'm1', label: 'Calacatta', revenue: 700_000, cost: 400_000, count: 1, margin: 300_000, marginRate: (300_000 / 700_000) * 100 }]);
  });

  it('recalcule un solde à partir des mouvements', () => {
    expect(
      recomputeBalance({ id: 'a', opening_balance: 1_000 }, [
        { type: 'encaissement', amount: 500, cash_account_id: 'a', counterpart_account_id: null },
        { type: 'decaissement', amount: 200, cash_account_id: 'a', counterpart_account_id: null },
        { type: 'virement_interne', amount: 100, cash_account_id: 'b', counterpart_account_id: 'a' },
        { type: 'virement_interne', amount: 50, cash_account_id: 'a', counterpart_account_id: 'b' },
      ]),
    ).toBe(1_350);
  });
});
