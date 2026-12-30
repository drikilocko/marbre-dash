import { hasPermission } from '@/auth/rbac';

/**
 * Droits RH dérivés des permissions RBAC (src/auth/rbac.ts) — point unique utilisé par l'UI.
 * Salaires et RIB = `hr.contracts`, paie = `hr.payroll` : la Secrétaire n'a ni l'un ni l'autre.
 */
export function hrAccess(perms: readonly string[]) {
  const can = (p: string) => hasPermission(perms, p);
  return {
    viewEmployees: can('hr.employees.view'),
    createEmployee: can('hr.employees.create'),
    updateEmployee: can('hr.employees.update'),
    deleteEmployee: can('hr.employees.delete'),
    /** Salaire de base, taux journalier, banque et RIB. */
    viewSalary: can('hr.contracts.view'),
    editContract: can('hr.contracts.create') && can('hr.contracts.update'),
    viewPayroll: can('hr.payroll.view'),
    runPayroll: can('hr.payroll.create'),
    validatePayroll: can('hr.payroll.validate'),
    exportPayroll: can('hr.payroll.export'),
    viewAttendance: can('hr.attendance.view'),
    punch: can('hr.attendance.create') && can('hr.attendance.update'),
    viewLeaves: can('hr.leaves.view'),
    requestLeave: can('hr.leaves.create'),
    validateLeave: can('hr.leaves.validate') && can('hr.leaves.update'),
    viewSafety: can('hr.safety.view'),
    editSafety: can('hr.safety.create'),
    /** Barème de paie, jours fériés, horaires : table `settings`. */
    editSettings: can('system.settings.update'),
  };
}

export type HrAccess = ReturnType<typeof hrAccess>;
