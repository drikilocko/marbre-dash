import type { Holiday, WorkHours } from './settings';

/** Logique de pointage : retards, heures supplémentaires, jours fériés, calendrier. */

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Heure courante à Lomé « HH:mm ». */
export function nowTime(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Lome',
  }).format(now);
}

/** Jour de la semaine (0 = dimanche) d'une date « AAAA-MM-JJ ». */
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86_400_000,
  );
}

/** Libellé du jour férié de cette date, ou null. */
export function holidayOf(date: string, holidays: Holiday[]): string | null {
  const md = date.slice(5);
  const hit = holidays.find((h) => (h.date.length === 5 ? h.date === md : h.date === date));
  return hit?.label ?? null;
}

/** Jour travaillé ? (dimanche jamais, samedi selon les horaires, fériés exclus). */
export function isWorkingDay(date: string, wh: WorkHours, holidays: Holiday[]): boolean {
  const wd = weekdayOf(date);
  if (wd === 0) return false;
  if (wd === 6 && !wh.saturday) return false;
  return holidayOf(date, holidays) === null;
}

export function endOfDay(date: string, wh: WorkHours): string {
  return weekdayOf(date) === 6 ? wh.saturday_end : wh.end;
}

/** Arrivée : présent ou en retard (au-delà de la tolérance), minutes de retard. */
export function evaluateCheckIn(
  time: string,
  wh: WorkHours,
): { status: 'present' | 'retard'; late_minutes: number } {
  const late = toMinutes(time) - toMinutes(wh.start);
  if (late > wh.late_tolerance_minutes) return { status: 'retard', late_minutes: late };
  return { status: 'present', late_minutes: 0 };
}

/** Départ : minutes d'heures supplémentaires au-delà de la fin de journée (seuil paramétrable). */
export function evaluateCheckOut(checkOut: string, date: string, wh: WorkHours): number {
  const extra = toMinutes(checkOut) - toMinutes(endOfDay(date, wh));
  return extra >= wh.overtime_threshold_minutes ? extra : 0;
}

/** Tous les jours « AAAA-MM-JJ » d'un mois « AAAA-MM ». */
export function monthDays(period: string): string[] {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: last }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}`);
}

export interface AttendanceLike {
  employee_id: string;
  work_date: string;
  status: 'present' | 'retard' | 'absent' | 'conge' | 'ferie' | 'mission';
  late_minutes: number;
  overtime_minutes: number;
}

export interface AttendanceSummary {
  present: number;
  late: number;
  absent: number;
  leave: number;
  holiday: number;
  mission: number;
  late_minutes: number;
  overtime_minutes: number;
}

export const emptySummary = (): AttendanceSummary => ({
  present: 0,
  late: 0,
  absent: 0,
  leave: 0,
  holiday: 0,
  mission: 0,
  late_minutes: 0,
  overtime_minutes: 0,
});

/** Synthèse par employé (présences, retards, absences, heures sup). */
export function summarizeAttendance(rows: AttendanceLike[]): Map<string, AttendanceSummary> {
  const out = new Map<string, AttendanceSummary>();
  for (const r of rows) {
    const s = out.get(r.employee_id) ?? emptySummary();
    if (r.status === 'present') s.present++;
    else if (r.status === 'retard') {
      s.present++;
      s.late++;
    } else if (r.status === 'absent') s.absent++;
    else if (r.status === 'conge') s.leave++;
    else if (r.status === 'ferie') s.holiday++;
    else s.mission++;
    s.late_minutes += r.late_minutes;
    s.overtime_minutes += r.overtime_minutes;
    out.set(r.employee_id, s);
  }
  return out;
}

/** Contenu attendu d'un QR de pointage : « EMP:ART-001 » (ou le matricule seul). */
export function parseBadge(raw: string): string {
  return raw.trim().toUpperCase();
}
