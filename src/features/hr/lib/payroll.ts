import type { IrppBracket, PayrollSettings } from './settings';

/**
 * Calcul brut → net d'un bulletin, entièrement piloté par les paramètres (`settings.payroll`).
 * Montants en ENTIERS FCFA. Fonctions pures : testées dans payroll.test.ts.
 */

export type PayslipLineKind = 'gain' | 'retenue' | 'cotisation_salariale' | 'cotisation_patronale';

export interface PayslipLine {
  code: string;
  label: string;
  kind: PayslipLineKind;
  base: number | null;
  rate: number | null;
  amount: number;
}

export interface VariableAmount {
  label: string;
  amount: number;
}

export interface AdvanceDeduction extends VariableAmount {
  /** Identifiant de l'avance / du prêt (advances_loans) remboursé. */
  id?: string;
}

export interface PayrollInput {
  /** Salaire de base mensuel du contrat. */
  base_salary: number;
  /** Taux journalier (journaliers) : si renseigné, la base = taux × jours de présence. */
  daily_rate?: number | null;
  /** Jours de présence (utilisé avec `daily_rate`). */
  present_days?: number;
  /** Heures hebdomadaires du contrat (taux horaire des heures sup). */
  weekly_hours: number;
  /** Jours non payés (absences injustifiées, congé sans solde). */
  unpaid_days?: number;
  overtime_hours?: number;
  /** Primes (rendement, transport…). */
  bonuses?: VariableAmount[];
  /** Retenues diverses (casse, sanctions…). */
  deductions?: VariableAmount[];
  /** Remboursements d'avances et de prêts du mois. */
  advances?: AdvanceDeduction[];
}

export interface PayslipResult {
  lines: PayslipLine[];
  base_salary: number;
  base_paid: number;
  worked_days: number;
  overtime_hours: number;
  overtime_amount: number;
  hourly_rate: number;
  gross: number;
  cnss_base: number;
  cnss_employee: number;
  taxable: number;
  irpp: number;
  other_deductions: number;
  advances_total: number;
  /** Total retenu au salarié (cotisations + impôt + retenues + avances). */
  employee_deductions: number;
  employer_charges: number;
  net: number;
  warnings: string[];
}

const round = (n: number) => Math.round(n);
const sum = (list: VariableAmount[] | undefined) =>
  (list ?? []).reduce((s, v) => s + Math.max(0, round(v.amount)), 0);

/** Impôt progressif par tranches (barème mensuel paramétrable). */
export function progressiveTax(taxable: number, brackets: IrppBracket[]): number {
  const sorted = [...brackets].sort(
    (a, b) => (a.up_to ?? Number.POSITIVE_INFINITY) - (b.up_to ?? Number.POSITIVE_INFINITY),
  );
  let tax = 0;
  let floor = 0;
  for (const b of sorted) {
    const top = b.up_to ?? Number.POSITIVE_INFINITY;
    if (taxable > floor) tax += ((Math.min(taxable, top) - floor) * b.rate) / 100;
    floor = top;
    if (taxable <= top) break;
  }
  return round(tax);
}

/** Taux horaire = salaire de base / heures mensuelles (heures hebdo × 52 / 12). */
export function hourlyRate(baseSalary: number, weeklyHours: number): number {
  const monthlyHours = (Math.max(1, weeklyHours) * 52) / 12;
  return baseSalary / monthlyHours;
}

export function computePayslip(input: PayrollInput, settings: PayrollSettings): PayslipResult {
  const warnings: string[] = [];
  const days = settings.working_days_per_month;
  const unpaid = settings.deduct_unpaid_absences ? Math.max(0, input.unpaid_days ?? 0) : 0;
  const workedDays =
    input.daily_rate && input.present_days !== undefined
      ? Math.max(0, input.present_days)
      : Math.max(0, days - unpaid);

  const basePaid =
    input.daily_rate && input.present_days !== undefined
      ? round(input.daily_rate * Math.max(0, input.present_days))
      : round((input.base_salary * Math.min(workedDays, days)) / days);

  const overtimeHours = Math.max(0, input.overtime_hours ?? 0);
  const rate = hourlyRate(input.base_salary, input.weekly_hours);
  const overtime = round(rate * settings.overtime_rate * overtimeHours);
  const bonuses = (input.bonuses ?? []).filter((b) => b.amount > 0);
  const bonusTotal = sum(bonuses);
  const gross = basePaid + overtime + bonusTotal;

  const cnssBase = settings.cnss_ceiling ? Math.min(gross, settings.cnss_ceiling) : gross;
  const cnssEmployee = round((cnssBase * settings.cnss_employee_rate) / 100);
  const employer = round((cnssBase * settings.cnss_employer_rate) / 100);
  const afterCnss = Math.max(0, gross - cnssEmployee);
  const taxable = round(afterCnss * (1 - settings.irpp_allowance_rate / 100));
  const irpp = progressiveTax(taxable, settings.irpp_brackets);

  const deductions = (input.deductions ?? []).filter((d) => d.amount > 0);
  const otherDeductions = sum(deductions);
  const advances = (input.advances ?? []).filter((a) => a.amount > 0);
  const advancesTotal = sum(advances);

  const employeeDeductions = cnssEmployee + irpp + otherDeductions + advancesTotal;
  const net = gross - employeeDeductions;
  if (net < 0) warnings.push('Le net est négatif : réduisez les retenues ou les remboursements.');
  if (unpaid > 0) warnings.push(`${unpaid} jour(s) non payé(s) déduit(s) du salaire de base.`);

  const lines: PayslipLine[] = [
    {
      code: 'SB',
      label:
        input.daily_rate && input.present_days !== undefined
          ? `Salaire journalier (${workedDays} j)`
          : unpaid > 0
            ? `Salaire de base (${workedDays}/${days} j)`
            : 'Salaire de base',
      kind: 'gain',
      base: input.daily_rate ?? input.base_salary,
      rate: null,
      amount: basePaid,
    },
  ];
  if (overtime > 0)
    lines.push({
      code: 'HS',
      label: `Heures supplémentaires (${formatHours(overtimeHours)} h)`,
      kind: 'gain',
      base: round(rate * overtimeHours),
      rate: settings.overtime_rate,
      amount: overtime,
    });
  bonuses.forEach((b, i) =>
    lines.push({
      code: `PR${i + 1}`,
      label: b.label || 'Prime',
      kind: 'gain',
      base: null,
      rate: null,
      amount: round(b.amount),
    }),
  );
  lines.push({
    code: 'CNSS',
    label: 'Cotisation CNSS salariale',
    kind: 'cotisation_salariale',
    base: cnssBase,
    rate: settings.cnss_employee_rate,
    amount: cnssEmployee,
  });
  if (irpp > 0)
    lines.push({
      code: 'IRPP',
      label: 'IRPP (barème paramétrable)',
      kind: 'retenue',
      base: taxable,
      rate: null,
      amount: irpp,
    });
  deductions.forEach((d, i) =>
    lines.push({
      code: `RET${i + 1}`,
      label: d.label || 'Retenue',
      kind: 'retenue',
      base: null,
      rate: null,
      amount: round(d.amount),
    }),
  );
  advances.forEach((a, i) =>
    lines.push({
      code: `AV${i + 1}`,
      label: a.label || 'Remboursement avance',
      kind: 'retenue',
      base: null,
      rate: null,
      amount: round(a.amount),
    }),
  );
  lines.push({
    code: 'CNSS-P',
    label: 'Cotisation CNSS patronale',
    kind: 'cotisation_patronale',
    base: cnssBase,
    rate: settings.cnss_employer_rate,
    amount: employer,
  });

  return {
    lines,
    base_salary: input.base_salary,
    base_paid: basePaid,
    worked_days: workedDays,
    overtime_hours: overtimeHours,
    overtime_amount: overtime,
    hourly_rate: rate,
    gross,
    cnss_base: cnssBase,
    cnss_employee: cnssEmployee,
    taxable,
    irpp,
    other_deductions: otherDeductions,
    advances_total: advancesTotal,
    employee_deductions: employeeDeductions,
    employer_charges: employer,
    net,
    warnings,
  };
}

/** 7.5 → « 7,5 » (heures). */
export function formatHours(h: number): string {
  return String(Math.round(h * 100) / 100).replace('.', ',');
}

/** Mensualité d'une avance / d'un prêt pour le mois : plafonnée au restant dû. */
export function advanceInstallment(advance: { monthly_deduction: number; remaining: number }) {
  return Math.max(0, Math.min(advance.monthly_deduction, advance.remaining));
}

/** Totaux d'une paie (journal). */
export function payrollTotals(
  slips: { gross: number; net: number; employer_charges: number; employee_deductions: number }[],
) {
  return slips.reduce(
    (t, s) => ({
      gross: t.gross + s.gross,
      net: t.net + s.net,
      employer: t.employer + s.employer_charges,
      deductions: t.deductions + s.employee_deductions,
    }),
    { gross: 0, net: 0, employer: 0, deductions: 0 },
  );
}

/** « 2026-12 » → mois précédent / suivant. */
export function shiftPeriod(period: string, delta: number): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function periodBounds(period: string): { start: string; end: string } {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, '0')}` };
}
