import type { DataSource } from '@/data/repository';
import type { AdvanceLoan, Attendance, Contract, Employee, Leave } from '@/domain';
import { todayIso } from '@/lib/format';
import { evaluateCheckIn, evaluateCheckOut, nowTime } from '../lib/attendance';
import { acquiredForYear, consumesBalance } from '../lib/leave';
import {
  advanceInstallment,
  computePayslip,
  periodBounds,
  payrollTotals,
  type PayslipResult,
  type VariableAmount,
} from '../lib/payroll';
import type { LeaveSettings, PayrollSettings, WorkHours } from '../lib/settings';

/* --------------------------------- Pointage --------------------------------- */

export async function punchIn(
  ds: DataSource,
  employeeId: string,
  wh: WorkHours,
  source: Attendance['source'] = 'manuel',
  time = nowTime(),
  date = todayIso(),
): Promise<Attendance> {
  const repo = ds.repo('attendances');
  const [existing] = await repo.list({
    where: { employee_id: employeeId, work_date: date },
    limit: 1,
  });
  const { status, late_minutes } = evaluateCheckIn(time, wh);
  if (existing) {
    if (existing.check_in) return existing;
    return repo.update(existing.id, { check_in: time, status, late_minutes, source });
  }
  return repo.create({
    employee_id: employeeId,
    work_date: date,
    check_in: time,
    status,
    late_minutes,
    source,
  });
}

export async function punchOut(
  ds: DataSource,
  attendance: Attendance,
  wh: WorkHours,
  time = nowTime(),
): Promise<Attendance> {
  return ds.repo('attendances').update(attendance.id, {
    check_out: time,
    overtime_minutes: evaluateCheckOut(time, attendance.work_date, wh),
  });
}

export async function markAbsent(ds: DataSource, employeeId: string, date = todayIso()) {
  const repo = ds.repo('attendances');
  const [existing] = await repo.list({
    where: { employee_id: employeeId, work_date: date },
    limit: 1,
  });
  if (existing)
    return repo.update(existing.id, {
      status: 'absent',
      check_in: null,
      check_out: null,
      late_minutes: 0,
    });
  return repo.create({ employee_id: employeeId, work_date: date, status: 'absent' });
}

/* ---------------------------------- Congés ---------------------------------- */

async function adjustBalance(
  ds: DataSource,
  employee: Pick<Employee, 'id' | 'hire_date'>,
  year: number,
  delta: number,
  settings: LeaveSettings,
) {
  const repo = ds.repo('leave_balances');
  const [bal] = await repo.list({ where: { employee_id: employee.id, year }, limit: 1 });
  if (bal)
    return repo.update(bal.id, { taken: Math.max(0, Math.round((bal.taken + delta) * 10) / 10) });
  return repo.create({
    employee_id: employee.id,
    year,
    acquired: acquiredForYear(employee.hire_date, year, settings.annual_days),
    taken: Math.max(0, delta),
    carried_over: 0,
  });
}

export async function decideLeave(
  ds: DataSource,
  leave: Leave,
  decision: 'approuve' | 'refuse' | 'annule',
  userId: string | null,
  settings: LeaveSettings,
): Promise<void> {
  const wasApproved = leave.status === 'approuve';
  await ds.repo('leaves').update(leave.id, {
    status: decision,
    approved_by: decision === 'annule' ? leave.approved_by : userId,
    approved_at: decision === 'annule' ? leave.approved_at : new Date().toISOString(),
  });
  const employee = await ds.repo('employees').get(leave.employee_id);
  if (!employee) return;
  const year = Number(leave.start_date.slice(0, 4));
  if (consumesBalance(leave.type)) {
    if (decision === 'approuve' && !wasApproved)
      await adjustBalance(ds, employee, year, leave.days, settings);
    if (decision === 'annule' && wasApproved)
      await adjustBalance(ds, employee, year, -leave.days, settings);
  }
  const today = todayIso();
  const coversToday = leave.start_date <= today && leave.end_date >= today;
  if (coversToday && decision === 'approuve' && employee.status === 'actif')
    await ds.repo('employees').update(employee.id, { status: 'en_conge' });
  if (coversToday && decision === 'annule' && employee.status === 'en_conge')
    await ds.repo('employees').update(employee.id, { status: 'actif' });
}

/* ----------------------------------- Paie ----------------------------------- */

export interface PayrollEntry {
  employee: Employee;
  contract: Contract;
  unpaid_days: number;
  present_days: number;
  overtime_hours: number;
  bonuses: VariableAmount[];
  deductions: VariableAmount[];
  advances: { id: string; label: string; amount: number }[];
}

/** Prépare les éléments variables d'une période depuis les présences, congés et avances. */
export async function preparePayroll(ds: DataSource, period: string): Promise<PayrollEntry[]> {
  const { start, end } = periodBounds(period);
  const [employees, contracts, attendances, leaves, advances] = await Promise.all([
    ds.repo('employees').list({ orderBy: { field: 'last_name' } }),
    ds.repo('contracts').list({ where: { status: 'actif' } }),
    ds.repo('attendances').list({ ranges: [{ field: 'work_date', gte: start, lte: end }] }),
    ds.repo('leaves').list({ where: { status: 'approuve', type: 'sans_solde' } }),
    ds.repo('advances_loans').list({ where: { status: 'en_cours' } }),
  ]);
  const contractByEmployee = new Map<string, Contract>();
  for (const c of contracts) {
    const prev = contractByEmployee.get(c.employee_id);
    if (!prev || c.start_date > prev.start_date) contractByEmployee.set(c.employee_id, c);
  }
  const out: PayrollEntry[] = [];
  for (const e of employees) {
    if (e.status === 'sorti' || e.hire_date > end) continue;
    const contract = contractByEmployee.get(e.id);
    if (!contract) continue;
    const mine = attendances.filter((a) => a.employee_id === e.id);
    const absent = mine.filter((a) => a.status === 'absent').length;
    const present = mine.filter(
      (a) => a.status === 'present' || a.status === 'retard' || a.status === 'mission',
    ).length;
    const unpaidLeave = leaves
      .filter((l) => l.employee_id === e.id && l.start_date <= end && l.end_date >= start)
      .reduce((s, l) => s + l.days, 0);
    const overtimeMin = mine.reduce((s, a) => s + a.overtime_minutes, 0);
    out.push({
      employee: e,
      contract,
      unpaid_days: absent + unpaidLeave,
      present_days: present,
      overtime_hours: Math.round((overtimeMin / 60) * 100) / 100,
      bonuses: [],
      deductions: [],
      advances: advances
        .filter((a) => a.employee_id === e.id)
        .map((a: AdvanceLoan) => ({
          id: a.id,
          label: a.type === 'pret' ? 'Remboursement de prêt' : "Remboursement d'avance",
          amount: advanceInstallment(a),
        }))
        .filter((a) => a.amount > 0),
    });
  }
  return out;
}

export function computeEntry(entry: PayrollEntry, settings: PayrollSettings): PayslipResult {
  return computePayslip(
    {
      base_salary: entry.contract.base_salary,
      daily_rate: entry.contract.type === 'journalier' ? entry.contract.daily_rate : null,
      present_days: entry.present_days,
      weekly_hours: entry.contract.weekly_hours,
      unpaid_days: entry.unpaid_days,
      overtime_hours: entry.overtime_hours,
      bonuses: entry.bonuses,
      deductions: entry.deductions,
      advances: entry.advances,
    },
    settings,
  );
}

/** Crée la paie (brouillon) : run + bulletins + rubriques. */
export async function createPayrollRun(
  ds: DataSource,
  period: string,
  entries: PayrollEntry[],
  settings: PayrollSettings,
): Promise<string> {
  const results = entries.map((e) => ({ entry: e, r: computeEntry(e, settings) }));
  const totals = payrollTotals(
    results.map(({ r }) => ({
      gross: r.gross,
      net: r.net,
      employer_charges: r.employer_charges,
      employee_deductions: r.employee_deductions,
    })),
  );
  const run = await ds.repo('payroll_runs').create({
    period,
    status: 'brouillon',
    run_date: todayIso(),
    total_gross: totals.gross,
    total_net: totals.net,
    total_employer_charges: totals.employer,
  });
  for (const { entry, r } of results) {
    const slip = await ds.repo('payslips').create({
      payroll_run_id: run.id,
      employee_id: entry.employee.id,
      base_salary: r.base_salary,
      gross: r.gross,
      employee_deductions: r.employee_deductions,
      employer_charges: r.employer_charges,
      net: r.net,
      worked_days: r.worked_days,
      overtime_hours: r.overtime_hours,
      status: 'brouillon',
    });
    await ds.repo('payslip_items').createMany(
      r.lines.map((l) => ({
        payslip_id: slip.id,
        // Le code AVn est relié à l'avance remboursée pour la validation.
        code: l.code.startsWith('AV')
          ? `AV:${entry.advances[Number(l.code.slice(2)) - 1]?.id ?? ''}`
          : l.code,
        label: l.label,
        kind: l.kind,
        base: l.base,
        rate: l.rate,
        amount: l.amount,
      })),
    );
  }
  return run.id;
}

/** Valide la paie : bulletins validés, remboursements d'avances imputés. */
export async function validatePayrollRun(ds: DataSource, runId: string, userId: string | null) {
  const slips = await ds.repo('payslips').list({ where: { payroll_run_id: runId } });
  for (const s of slips) {
    const items = await ds.repo('payslip_items').list({ where: { payslip_id: s.id } });
    for (const it of items) {
      if (!it.code.startsWith('AV:')) continue;
      const adv = await ds.repo('advances_loans').get(it.code.slice(3));
      if (!adv) continue;
      const remaining = Math.max(0, adv.remaining - it.amount);
      await ds
        .repo('advances_loans')
        .update(adv.id, { remaining, status: remaining === 0 ? 'solde' : adv.status });
    }
    await ds.repo('payslips').update(s.id, { status: 'valide' });
  }
  await ds.repo('payroll_runs').update(runId, { status: 'valide', validated_by: userId });
}

export async function markPayrollPaid(ds: DataSource, runId: string) {
  const slips = await ds.repo('payslips').list({ where: { payroll_run_id: runId } });
  const today = todayIso();
  for (const s of slips) await ds.repo('payslips').update(s.id, { status: 'paye', paid_at: today });
  await ds.repo('payroll_runs').update(runId, { status: 'paye' });
}

/** Supprime une paie brouillon (suppression logique, annulable). */
export async function deletePayrollRun(
  ds: DataSource,
  runId: string,
): Promise<() => Promise<void>> {
  const slips = await ds.repo('payslips').list({ where: { payroll_run_id: runId } });
  for (const s of slips) await ds.repo('payslips').remove(s.id);
  await ds.repo('payroll_runs').remove(runId);
  return async () => {
    await ds.repo('payroll_runs').restore(runId);
    for (const s of slips) await ds.repo('payslips').restore(s.id);
  };
}
