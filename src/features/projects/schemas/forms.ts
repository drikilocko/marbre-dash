import { z } from 'zod';
import { PRIORITIES, PROJECT_STATUSES, PROJECT_TYPES } from '@/domain';

/** Date facultative : chaîne vide → null. */
export const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date invalide');

const optionalId = z
  .string()
  .transform((v) => (v === '' ? null : v))
  .nullable();

const money = z.coerce
  .number({ invalid_type_error: 'Montant invalide' })
  .int('Montant entier en FCFA')
  .nonnegative('Montant positif');

const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v));

export const projectFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Nom du projet requis'),
    client_id: z.string().uuid('Choisissez un client'),
    type: z.enum(PROJECT_TYPES),
    site_address: z.string().trim().min(3, 'Adresse du chantier requise'),
    city: z.string().trim().min(2, 'Ville requise'),
    planned_start: optionalDate,
    planned_end: optionalDate,
    manager_id: optionalId,
    sale_amount: money,
    estimated_cost: money,
    status: z.enum(PROJECT_STATUSES),
    progress: z.coerce.number().int().min(0).max(100),
    notes: optionalText,
  })
  .refine((v) => !v.planned_start || !v.planned_end || v.planned_end >= v.planned_start, {
    message: 'La fin prévue doit suivre le début',
    path: ['planned_end'],
  });
export type ProjectFormIn = z.input<typeof projectFormSchema>;
export type ProjectFormOut = z.output<typeof projectFormSchema>;

export const installationFormSchema = z.object({
  project_id: z.string().uuid('Choisissez un projet'),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date requise'),
  start_time: z
    .string()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || /^\d{2}:\d{2}$/.test(v), 'Heure invalide'),
  team_lead_id: optionalId,
  team_member_ids: z.array(z.string().uuid()),
  vehicle: optionalText,
  status: z.enum(['planifiee', 'en_cours', 'terminee', 'reportee']),
});
export type InstallationFormIn = z.input<typeof installationFormSchema>;
export type InstallationFormOut = z.output<typeof installationFormSchema>;

export const ticketFormSchema = z.object({
  client_id: z.string().uuid('Choisissez un client'),
  project_id: optionalId,
  title: z.string().trim().min(2, 'Objet requis'),
  description: optionalText,
  priority: z.enum(PRIORITIES),
  status: z.enum(['ouvert', 'planifie', 'en_cours', 'resolu', 'clos']),
  under_warranty: z.boolean(),
  opened_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date requise'),
  assigned_to: optionalId,
  cost: money,
});
export type TicketFormIn = z.input<typeof ticketFormSchema>;
export type TicketFormOut = z.output<typeof ticketFormSchema>;

export const receptionFormSchema = z.object({
  signed_by: z.string().trim().min(2, 'Nom du signataire requis'),
  has_reserves: z.boolean(),
  reserves: z.string().trim(),
  close_project: z.boolean(),
});
export type ReceptionForm = z.infer<typeof receptionFormSchema>;
