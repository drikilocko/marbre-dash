import { addDays, holidayOf, weekdayOf } from './attendance';
import type { Holiday, LeaveSettings } from './settings';

/** Congés : décompte des jours, soldes, chevauchements. */

/** Jours de congé décomptés entre deux dates incluses (dimanches et fériés exclus). */
export function countLeaveDays(
  start: string,
  end: string,
  holidays: Holiday[],
  settings: Pick<LeaveSettings, 'count_saturday'>,
): number {
  if (end < start) return 0;
  let n = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const wd = weekdayOf(d);
    if (wd === 0) continue;
    if (wd === 6 && !settings.count_saturday) continue;
    if (holidayOf(d, holidays)) continue;
    n++;
  }
  return n;
}

export interface BalanceLike {
  acquired: number;
  taken: number;
  carried_over: number;
}

export interface LeaveBalanceView {
  acquired: number;
  carried_over: number;
  taken: number;
  pending: number;
  /** Solde disponible (acquis + report − pris). */
  available: number;
  /** Solde après validation des demandes en attente. */
  projected: number;
}

export function leaveBalance(
  balance: BalanceLike | null | undefined,
  pendingDays = 0,
  defaultAcquired = 0,
): LeaveBalanceView {
  const acquired = balance?.acquired ?? defaultAcquired;
  const carried = balance?.carried_over ?? 0;
  const taken = balance?.taken ?? 0;
  const available = round1(acquired + carried - taken);
  return {
    acquired,
    carried_over: carried,
    taken,
    pending: pendingDays,
    available,
    projected: round1(available - pendingDays),
  };
}

/** Droits acquis au prorata des mois travaillés dans l'année (embauche en cours d'année). */
export function acquiredForYear(hireDate: string, year: number, annualDays: number): number {
  const hireYear = Number(hireDate.slice(0, 4));
  if (hireYear < year) return annualDays;
  if (hireYear > year) return 0;
  const months = 12 - Number(hireDate.slice(5, 7)) + 1;
  return round1((annualDays * months) / 12);
}

/** Seuls les congés annuels consomment le solde. */
export function consumesBalance(type: string): boolean {
  return type === 'annuel';
}

export function overlaps(
  a: { start_date: string; end_date: string },
  b: { start_date: string; end_date: string },
): boolean {
  return a.start_date <= b.end_date && b.start_date <= a.end_date;
}

export interface LeaveRequestCheck {
  type: string;
  start_date: string;
  end_date: string;
  days: number;
}

/** Contrôles avant d'enregistrer une demande ; renvoie les messages d'erreur. */
export function checkLeaveRequest(
  req: LeaveRequestCheck,
  available: number,
  existing: { start_date: string; end_date: string; status: string }[],
): string[] {
  const errors: string[] = [];
  if (req.end_date < req.start_date) errors.push('La date de fin précède la date de début.');
  if (req.days <= 0) errors.push('Aucun jour ouvré dans cette période.');
  if (consumesBalance(req.type) && req.days > available)
    errors.push(`Solde insuffisant : ${formatDays(available)} disponible(s).`);
  if (
    existing.some((l) => (l.status === 'en_attente' || l.status === 'approuve') && overlaps(l, req))
  )
    errors.push('Une autre demande couvre déjà ces dates.');
  return errors;
}

export function formatDays(n: number): string {
  const v = round1(n);
  return `${String(v).replace('.', ',')} j`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
