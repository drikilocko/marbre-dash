import type { DataSource } from '@/data';
import type { Attendance, InputOf } from '@/domain';
import { nextNumber } from './planning';
import { prepareFile } from './media';

/**
 * Règles métier multi-tables du module Chantiers (au-dessus des repositories).
 * Toutes les écritures passent par `ds.repo()` : validation Zod, permissions, audit.
 */

export const DEFAULT_NUMBERING = {
  project: 'PRJ-{YYYY}-{###}',
  ticket: 'SAV-{YYYY}-{###}',
};

/** Lit un paramètre ; renvoie `fallback` si absent ou non lisible pour ce rôle. */
export async function readSetting<T>(ds: DataSource, key: string, fallback: T): Promise<T> {
  try {
    const rows = await ds.repo('settings').list({ where: { key }, limit: 1 });
    const value = rows[0]?.value as T | undefined;
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

async function numberingPattern(ds: DataSource, kind: 'project' | 'ticket'): Promise<string> {
  const numbering = await readSetting<Record<string, string>>(ds, 'numbering', {});
  return numbering[kind] ?? DEFAULT_NUMBERING[kind];
}

export async function createProject(
  ds: DataSource,
  input: Omit<InputOf<'projects'>, 'code'>,
  today: string,
) {
  const pattern = await numberingPattern(ds, 'project');
  const existing = await ds.repo('projects').list({ includeDeleted: true });
  const code = nextNumber(
    pattern,
    existing.map((p) => p.code),
    today,
  );
  return ds.repo('projects').create({ ...input, code });
}

export async function createTicket(
  ds: DataSource,
  input: Omit<InputOf<'after_sales_tickets'>, 'number'>,
  today: string,
) {
  const pattern = await numberingPattern(ds, 'ticket');
  const existing = await ds.repo('after_sales_tickets').list({ includeDeleted: true });
  const number = nextNumber(
    pattern,
    existing.map((t) => t.number),
    today,
  );
  return ds.repo('after_sales_tickets').create({ ...input, number });
}

/** Joint un fichier (photo, plan, PV…) à une entité : table polymorphe `documents`. */
export async function attachFile(
  ds: DataSource,
  file: File,
  target: {
    entity: string;
    entity_id: string;
    category: InputOf<'documents'>['category'];
    phase?: 'avant' | 'pendant' | 'apres' | null;
  },
) {
  const prepared = await prepareFile(file);
  return ds.repo('documents').create({
    entity: target.entity,
    entity_id: target.entity_id,
    name: prepared.name,
    mime_type: prepared.mime_type,
    size_bytes: prepared.size_bytes,
    storage_path: prepared.dataUrl,
    category: target.category,
    phase: target.phase ?? null,
  });
}

/** PV de réception signé : clôt la pose et, si demandé, le projet. */
export async function signReception(
  ds: DataSource,
  installationId: string,
  data: {
    signedBy: string;
    signatureDataUrl: string;
    reserves: string | null;
    closeProject: boolean;
    today: string;
  },
) {
  const inst = await ds.repo('installations').update(installationId, {
    status: 'terminee',
    reception_signed_at: new Date().toISOString(),
    signed_by: data.signedBy,
    signature_path: data.signatureDataUrl,
    reserves: data.reserves,
  });
  if (data.closeProject) {
    await ds.repo('projects').update(inst.project_id, {
      status: 'termine',
      actual_end: data.today,
      progress: 100,
    });
  } else {
    const project = await ds.repo('projects').get(inst.project_id);
    if (project && project.status !== 'termine')
      await ds.repo('projects').update(inst.project_id, { status: 'en_pose' });
  }
  return inst;
}

/** Démarrer une pose depuis le terrain. */
export async function startInstallation(ds: DataSource, installationId: string, today: string) {
  const inst = await ds.repo('installations').update(installationId, { status: 'en_cours' });
  const project = await ds.repo('projects').get(inst.project_id);
  if (project && !['termine', 'annule'].includes(project.status))
    await ds.repo('projects').update(project.id, {
      status: 'en_pose',
      actual_start: project.actual_start ?? today,
    });
  return inst;
}

export type ClockResult = { kind: 'arrivee' | 'depart' | 'deja'; attendance: Attendance };

/** Pointage rapide : 1er appui = arrivée, 2e = départ. Horaires lus dans `hr.work_hours`. */
export async function quickClock(
  ds: DataSource,
  employeeId: string,
  today: string,
  time: string,
): Promise<ClockResult> {
  const repo = ds.repo('attendances');
  const [existing] = await repo.list({ where: { employee_id: employeeId, work_date: today }, limit: 1 });
  if (!existing) {
    const hours = await readSetting(ds, 'hr.work_hours', {
      start: '07:30',
      late_tolerance_minutes: 10,
    });
    const late = minutes(time) - minutes(hours.start) - (hours.late_tolerance_minutes ?? 0);
    const attendance = await repo.create({
      employee_id: employeeId,
      work_date: today,
      check_in: time,
      status: late > 0 ? 'retard' : 'present',
      late_minutes: late > 0 ? late + (hours.late_tolerance_minutes ?? 0) : 0,
      source: 'manuel',
    });
    return { kind: 'arrivee', attendance };
  }
  if (!existing.check_out) {
    const attendance = await repo.update(existing.id, { check_out: time });
    return { kind: 'depart', attendance };
  }
  return { kind: 'deja', attendance: existing };
}

function minutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Heure locale de Lomé « HH:mm ». */
export function nowTime(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Lome',
  }).format(now);
}
