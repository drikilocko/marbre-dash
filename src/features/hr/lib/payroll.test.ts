import {
  advanceInstallment,
  computePayslip,
  payrollTotals,
  progressiveTax,
  shiftPeriod,
} from './payroll';
import { DEFAULT_PAYROLL_SETTINGS, parsePayrollSettings, type PayrollSettings } from './settings';

const S: PayrollSettings = DEFAULT_PAYROLL_SETTINGS;

describe('Barème IRPP progressif', () => {
  it('applique chaque tranche sur sa part de revenu', () => {
    expect(progressiveTax(60000, S.irpp_brackets)).toBe(0);
    // (250 000 − 75 000) × 3 % = 5 250
    expect(progressiveTax(250000, S.irpp_brackets)).toBe(5250);
    // 5 250 + (400 000 − 250 000) × 10 % = 20 250
    expect(progressiveTax(400000, S.irpp_brackets)).toBe(20250);
    // 5 250 + 25 000 + (600 000 − 500 000) × 20 % = 50 250
    expect(progressiveTax(600000, S.irpp_brackets)).toBe(50250);
  });

  it('accepte des tranches dans le désordre', () => {
    const shuffled = [...S.irpp_brackets].reverse();
    expect(progressiveTax(400000, shuffled)).toBe(20250);
  });
});

describe('Calcul brut → net', () => {
  it('reproduit le bulletin de démonstration (sans variable)', () => {
    const r = computePayslip({ base_salary: 140000, weekly_hours: 40 }, S);
    expect(r.gross).toBe(140000);
    expect(r.cnss_employee).toBe(5600); // 4 %
    expect(r.taxable).toBe(134400);
    expect(r.irpp).toBe(1782); // (134 400 − 75 000) × 3 %
    expect(r.net).toBe(132618);
    expect(r.employer_charges).toBe(24500); // 17,5 %
    expect(r.employee_deductions).toBe(5600 + 1782);
    expect(r.lines.map((l) => l.code)).toEqual(['SB', 'CNSS', 'IRPP', 'CNSS-P']);
  });

  it('ajoute heures sup majorées, primes, retenues et avances', () => {
    const r = computePayslip(
      {
        base_salary: 173333,
        weekly_hours: 40,
        overtime_hours: 10,
        bonuses: [{ label: 'Prime de rendement', amount: 20000 }],
        deductions: [{ label: 'Casse', amount: 5000 }],
        advances: [{ id: 'a1', label: 'Avance', amount: 25000 }],
      },
      S,
    );
    // taux horaire = 173 333 / 173,33 ≈ 1 000 ; × 1,25 × 10 h ≈ 12 500
    expect(r.overtime_amount).toBe(12500);
    expect(r.gross).toBe(173333 + 12500 + 20000);
    const cnss = Math.round((r.gross * 4) / 100);
    expect(r.cnss_employee).toBe(cnss);
    expect(r.net).toBe(r.gross - cnss - r.irpp - 5000 - 25000);
    expect(r.lines.some((l) => l.code === 'HS' && l.rate === 1.25)).toBe(true);
    expect(r.lines.filter((l) => l.kind === 'retenue').map((l) => l.code)).toEqual(
      expect.arrayContaining(['RET1', 'AV1']),
    );
  });

  it('proratise les jours non payés selon les jours de référence', () => {
    const r = computePayslip({ base_salary: 130000, weekly_hours: 40, unpaid_days: 2 }, S);
    expect(r.worked_days).toBe(24);
    expect(r.base_paid).toBe(120000); // 130 000 × 24 / 26
    expect(r.warnings[0]).toMatch(/2 jour/);
  });

  it('paie les journaliers au taux journalier × jours de présence', () => {
    const r = computePayslip(
      { base_salary: 130000, daily_rate: 5000, present_days: 20, weekly_hours: 40 },
      S,
    );
    expect(r.base_paid).toBe(100000);
    expect(r.worked_days).toBe(20);
  });

  it('respecte le plafond CNSS et les taux paramétrés', () => {
    const custom = parsePayrollSettings({
      ...S,
      cnss_employee_rate: 5,
      cnss_employer_rate: 20,
      cnss_ceiling: 100000,
    });
    const r = computePayslip({ base_salary: 300000, weekly_hours: 40 }, custom);
    expect(r.cnss_base).toBe(100000);
    expect(r.cnss_employee).toBe(5000);
    expect(r.employer_charges).toBe(20000);
  });

  it('applique l’abattement sur le revenu imposable', () => {
    const custom = parsePayrollSettings({ ...S, irpp_allowance_rate: 20 });
    const r = computePayslip({ base_salary: 140000, weekly_hours: 40 }, custom);
    expect(r.taxable).toBe(Math.round(134400 * 0.8));
  });

  it('signale un net négatif', () => {
    const r = computePayslip(
      { base_salary: 50000, weekly_hours: 40, advances: [{ label: 'Prêt', amount: 80000 }] },
      S,
    );
    expect(r.net).toBeLessThan(0);
    expect(r.warnings.join(' ')).toMatch(/négatif/);
  });
});

describe('Paramètres et utilitaires', () => {
  it('retombe sur les valeurs de démonstration si le paramètre est illisible', () => {
    expect(parsePayrollSettings(null)).toEqual(S);
    expect(parsePayrollSettings({ cnss_employee_rate: 'x' })).toEqual(S);
    expect(parsePayrollSettings({ cnss_employee_rate: 6 }).cnss_employee_rate).toBe(6);
  });

  it('plafonne la mensualité au restant dû', () => {
    expect(advanceInstallment({ monthly_deduction: 30000, remaining: 10000 })).toBe(10000);
    expect(advanceInstallment({ monthly_deduction: 30000, remaining: 90000 })).toBe(30000);
  });

  it('totalise un journal de paie et change de période', () => {
    const t = payrollTotals([
      { gross: 100, net: 80, employer_charges: 17, employee_deductions: 20 },
      { gross: 200, net: 150, employer_charges: 35, employee_deductions: 50 },
    ]);
    expect(t).toEqual({ gross: 300, net: 230, employer: 52, deductions: 70 });
    expect(shiftPeriod('2026-12', 1)).toBe('2027-01');
    expect(shiftPeriod('2026-01', -1)).toBe('2025-12');
  });
});
