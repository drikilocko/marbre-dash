import { z } from 'zod';

/**
 * Paramètres RH lus dans la table `settings` (clés `payroll`, `hr.work_hours`,
 * `hr.public_holidays`, `hr.leaves`). Aucune règle légale n'est codée en dur :
 * les valeurs ci-dessous ne sont que des DÉFAUTS DE DÉMONSTRATION, identiques au seed,
 * utilisés quand un paramètre est absent ou illisible. Ils doivent être validés par le comptable.
 */

export const PAYROLL_WARNING =
  'Barème à valider par votre comptable : taux de démonstration, à confirmer avant toute paie réelle.';

const bracketSchema = z.object({
  up_to: z.number().nonnegative().nullable(),
  rate: z.number().min(0).max(100),
});
export type IrppBracket = z.infer<typeof bracketSchema>;

export const payrollSettingsSchema = z.object({
  warning: z.string().default(PAYROLL_WARNING),
  /** Cotisation CNSS salariale (%). */
  cnss_employee_rate: z.number().min(0).max(100).default(4),
  /** Cotisation CNSS patronale (%). */
  cnss_employer_rate: z.number().min(0).max(100).default(17.5),
  /** Plafond mensuel de l'assiette CNSS (FCFA), null = sans plafond. */
  cnss_ceiling: z.number().int().positive().nullable().default(null),
  /** Majoration des heures supplémentaires (1,25 = +25 %). */
  overtime_rate: z.number().min(1).max(5).default(1.25),
  /** Jours ouvrables de référence par mois (prorata des absences). */
  working_days_per_month: z.number().int().min(1).max(31).default(26),
  /** Abattement forfaitaire appliqué au revenu imposable avant barème (%). */
  irpp_allowance_rate: z.number().min(0).max(100).default(0),
  /** Retirer du salaire de base les absences non justifiées / congés sans solde. */
  deduct_unpaid_absences: z.boolean().default(true),
  irpp_brackets: z
    .array(bracketSchema)
    .min(1)
    .default([
      { up_to: 75000, rate: 0 },
      { up_to: 250000, rate: 3 },
      { up_to: 500000, rate: 10 },
      { up_to: null, rate: 20 },
    ]),
});
export type PayrollSettings = z.infer<typeof payrollSettingsSchema>;

export const DEFAULT_PAYROLL_SETTINGS: PayrollSettings = payrollSettingsSchema.parse({});

const HHMM = /^\d{2}:\d{2}$/;
export const workHoursSchema = z.object({
  start: z.string().regex(HHMM).default('07:30'),
  end: z.string().regex(HHMM).default('17:00'),
  /** Le samedi est-il travaillé ? */
  saturday: z.boolean().default(true),
  saturday_end: z.string().regex(HHMM).default('13:00'),
  late_tolerance_minutes: z.number().int().min(0).default(10),
  /** En dessous de ce dépassement, on ne compte pas d'heures supplémentaires. */
  overtime_threshold_minutes: z.number().int().min(0).default(30),
});
export type WorkHours = z.infer<typeof workHoursSchema>;
export const DEFAULT_WORK_HOURS: WorkHours = workHoursSchema.parse({});

/** Jour férié : « MM-JJ » (chaque année) ou « AAAA-MM-JJ » (fête mobile d'une année). */
export const holidaySchema = z.object({
  date: z.string().regex(/^(\d{4}-)?\d{2}-\d{2}$/, 'Format MM-JJ ou AAAA-MM-JJ'),
  label: z.string().trim().min(2),
});
export type Holiday = z.infer<typeof holidaySchema>;

/** Liste par défaut (Togo, fêtes fixes) — modifiable dans l'écran Présences. */
export const DEFAULT_TOGO_HOLIDAYS: Holiday[] = [
  { date: '01-01', label: 'Jour de l’An' },
  { date: '01-13', label: 'Fête de la Libération' },
  { date: '04-27', label: 'Fête de l’Indépendance' },
  { date: '05-01', label: 'Fête du Travail' },
  { date: '06-21', label: 'Journée des Martyrs' },
  { date: '08-15', label: 'Assomption' },
  { date: '11-01', label: 'Toussaint' },
  { date: '12-25', label: 'Noël' },
];

export const leaveSettingsSchema = z.object({
  /** Jours de congés payés acquis par an. */
  annual_days: z.number().min(0).max(60).default(30),
  /** Le samedi est-il décompté dans les jours de congé ? */
  count_saturday: z.boolean().default(true),
});
export type LeaveSettings = z.infer<typeof leaveSettingsSchema>;
export const DEFAULT_LEAVE_SETTINGS: LeaveSettings = leaveSettingsSchema.parse({});

export function parsePayrollSettings(value: unknown): PayrollSettings {
  const r = payrollSettingsSchema.safeParse(value ?? {});
  return r.success ? r.data : DEFAULT_PAYROLL_SETTINGS;
}

export function parseWorkHours(value: unknown): WorkHours {
  const r = workHoursSchema.safeParse(value ?? {});
  return r.success ? r.data : DEFAULT_WORK_HOURS;
}

export function parseHolidays(value: unknown): Holiday[] {
  const r = z.array(holidaySchema).safeParse(value);
  return r.success ? r.data : DEFAULT_TOGO_HOLIDAYS;
}

export function parseLeaveSettings(value: unknown): LeaveSettings {
  const r = leaveSettingsSchema.safeParse(value ?? {});
  return r.success ? r.data : DEFAULT_LEAVE_SETTINGS;
}

export const SETTING_KEYS = {
  payroll: 'payroll',
  workHours: 'hr.work_hours',
  holidays: 'hr.public_holidays',
  leaves: 'hr.leaves',
} as const;
