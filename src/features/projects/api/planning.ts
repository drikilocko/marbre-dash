import type { Installation, Project } from '@/domain';

/** Statuts qui « ferment » un projet (plus de retard possible). */
export const CLOSED_PROJECT_STATUSES = ['termine', 'annule'] as const;
export const OPEN_PROJECT_STATUSES = [
  'a_planifier',
  'mesures',
  'en_production',
  'pret_pose',
  'en_pose',
  'sav',
] as const;

const DAY_MS = 86_400_000;
const toUtc = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export function addDays(iso: string, days: number): string {
  return new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Un projet est en retard si sa fin prévue est passée et qu'il n'est ni terminé ni annulé. */
export function isProjectLate(
  p: Pick<Project, 'planned_end' | 'status' | 'actual_end'>,
  today: string,
): boolean {
  if ((CLOSED_PROJECT_STATUSES as readonly string[]).includes(p.status)) return false;
  return Boolean(p.planned_end && p.planned_end < today && !p.actual_end);
}

/**
 * Prochain numéro selon un modèle des paramètres (« PRJ-{YYYY}-{###} »).
 * Le compteur repart à 1 chaque année ; on prend le plus grand numéro existant + 1.
 */
export function nextNumber(pattern: string, existing: readonly string[], today: string): string {
  const year = today.slice(0, 4);
  const hashes = /\{(#+)\}/.exec(pattern);
  const width = hashes?.[1]?.length ?? 3;
  const withYear = pattern.replace('{YYYY}', year);
  const [prefix = '', suffix = ''] = withYear.split(/\{#+\}/);
  let max = 0;
  for (const code of existing) {
    if (!code.startsWith(prefix) || !code.endsWith(suffix)) continue;
    const n = Number(code.slice(prefix.length, code.length - suffix.length));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(width, '0')}${suffix}`;
}

/* ----------------------------------- Gantt ----------------------------------- */

export interface GanttBar {
  id: string;
  /** Position et largeur en % de la fenêtre. */
  left: number;
  width: number;
  /** Début ou fin hors de la fenêtre (affichage d'une flèche). */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** Place une période [start, end] dans la fenêtre [from, from + days[. Null si hors fenêtre. */
export function ganttBar(
  id: string,
  start: string | null,
  end: string | null,
  from: string,
  days: number,
): GanttBar | null {
  if (!start) return null;
  const s = daysBetween(from, start);
  const e = daysBetween(from, end && end >= start ? end : start) + 1;
  if (e <= 0 || s >= days) return null;
  const cs = Math.max(0, s);
  const ce = Math.min(days, e);
  return {
    id,
    left: (cs / days) * 100,
    width: Math.max(((ce - cs) / days) * 100, 0.8),
    clippedStart: s < 0,
    clippedEnd: e > days,
  };
}

/** Lundi de la semaine d'une date. */
export function startOfWeek(iso: string): string {
  const dow = (new Date(toUtc(iso)).getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

/** Grille d'un mois calendaire (semaines du lundi au dimanche), 35 ou 42 cases. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const start = startOfWeek(first);
  const next = new Date(toUtc(first));
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = addDays(next.toISOString().slice(0, 10), -1);
  const total = daysBetween(start, last) + 1;
  const cells = Math.ceil(total / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(start, i));
}

export function shiftMonth(month: string, delta: number): string {
  const d = new Date(toUtc(`${month}-01`));
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}

/* ------------------------------- Conflits de pose ------------------------------- */

export interface BookingConflict {
  installationId: string;
  reason: 'vehicule' | 'equipe';
  detail: string;
}

/**
 * Détecte les doubles réservations d'un véhicule ou d'un poseur le même jour.
 * `employeeName` sert au message.
 */
export function findBookingConflicts(
  draft: {
    id?: string;
    scheduled_date: string;
    vehicle?: string | null;
    team_lead_id?: string | null;
    team_member_ids?: string[];
  },
  existing: Pick<
    Installation,
    'id' | 'scheduled_date' | 'vehicle' | 'team_lead_id' | 'team_member_ids' | 'status'
  >[],
  employeeName: (id: string) => string = (id) => id,
): BookingConflict[] {
  const people = new Set(
    [draft.team_lead_id, ...(draft.team_member_ids ?? [])].filter((x): x is string => !!x),
  );
  const out: BookingConflict[] = [];
  for (const i of existing) {
    if (i.id === draft.id || i.scheduled_date !== draft.scheduled_date) continue;
    if (i.status === 'reportee' || i.status === 'terminee') continue;
    if (draft.vehicle && i.vehicle && draft.vehicle.trim() === i.vehicle.trim())
      out.push({ installationId: i.id, reason: 'vehicule', detail: i.vehicle });
    for (const p of [i.team_lead_id, ...i.team_member_ids]) {
      if (p && people.has(p))
        out.push({ installationId: i.id, reason: 'equipe', detail: employeeName(p) });
    }
  }
  return out;
}

/** L'employé fait-il partie de l'équipe de la pose ? */
export function isOnTeam(
  i: Pick<Installation, 'team_lead_id' | 'team_member_ids'>,
  employeeId: string,
): boolean {
  return i.team_lead_id === employeeId || i.team_member_ids.includes(employeeId);
}
