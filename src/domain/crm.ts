import { z } from 'zod';
import {
  defineEntity,
  projectTypeSchema,
  zDate,
  zFk,
  zInt,
  zMoney,
  zPhone,
  zText,
  zTimestamp,
} from './common';

export const CLIENT_TYPES = [
  'particulier',
  'professionnel',
  'architecte',
  'promoteur',
  'revendeur',
] as const;
export const CLIENT_TYPE_LABELS: Record<(typeof CLIENT_TYPES)[number], string> = {
  particulier: 'Particulier',
  professionnel: 'Professionnel',
  architecte: 'Architecte',
  promoteur: 'Promoteur',
  revendeur: 'Revendeur',
};

export const ACQUISITION_SOURCES = [
  'bouche_a_oreille',
  'facebook',
  'whatsapp',
  'site_web',
  'salon',
  'architecte',
  'passage',
  'autre',
] as const;
export const SOURCE_LABELS: Record<(typeof ACQUISITION_SOURCES)[number], string> = {
  bouche_a_oreille: 'Bouche-à-oreille',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  site_web: 'Site web',
  salon: 'Salon / foire',
  architecte: 'Recommandation architecte',
  passage: 'Passage au showroom',
  autre: 'Autre',
};

export const clients = defineEntity({
  table: 'clients',
  label: { one: 'Client', many: 'Clients' },
  resource: 'clients',
  shape: {
    code: zText(),
    type: z.enum(CLIENT_TYPES),
    name: zText().min(2, 'Nom requis'),
    company: zText().nullable(),
    phone: zPhone(),
    phone2: zText().nullable(),
    email: z.string().email('E-mail invalide').nullable(),
    city: zText().default('Lomé'),
    district: zText().nullable(),
    address: zText().nullable(),
    nif: zText().nullable(),
    rccm: zText().nullable(),
    payment_terms_days: zInt().nonnegative().default(0),
    credit_limit: zMoney().default(0),
    source: z.enum(ACQUISITION_SOURCES).default('autre'),
    tags: z.array(z.string()).default([]),
    score: zInt().min(0).max(100).default(50),
    status: z.enum(['actif', 'inactif', 'prospect']).default('actif'),
    sales_rep_id: zFk('employees').nullable(),
    notes: zText().nullable(),
  },
  search: ['code', 'name', 'company', 'phone', 'email', 'district'],
  indexes: ['type', 'status', 'city'],
  unique: ['code'],
});

export const contacts = defineEntity({
  table: 'contacts',
  label: { one: 'Contact', many: 'Contacts' },
  resource: 'clients',
  shape: {
    client_id: zFk('clients'),
    name: zText().min(2),
    role: zText().nullable(),
    phone: zText().nullable(),
    email: z.string().email().nullable(),
    is_primary: z.boolean().default(false),
  },
  search: ['name', 'phone'],
});

export const clientAddresses = defineEntity({
  table: 'client_addresses',
  label: { one: 'Adresse de chantier', many: 'Adresses de chantier' },
  resource: 'clients',
  shape: {
    client_id: zFk('clients'),
    label: zText(),
    address: zText(),
    city: zText().default('Lomé'),
    district: zText().nullable(),
    gps: zText().nullable(),
    is_default: z.boolean().default(false),
  },
});

export const LEAD_STAGES = [
  'nouveau',
  'mesures',
  'devis_envoye',
  'negociation',
  'gagne',
  'perdu',
] as const;
export const LEAD_STAGE_LABELS: Record<(typeof LEAD_STAGES)[number], string> = {
  nouveau: 'Nouveau',
  mesures: 'Mesures',
  devis_envoye: 'Devis envoyé',
  negociation: 'Négociation',
  gagne: 'Gagné',
  perdu: 'Perdu',
};

export const leads = defineEntity({
  table: 'leads',
  label: { one: 'Prospect', many: 'Prospects' },
  resource: 'leads',
  shape: {
    client_id: zFk('clients').nullable(),
    name: zText().min(2),
    phone: zPhone(),
    email: z.string().email().nullable(),
    project_type: projectTypeSchema,
    stage: z.enum(LEAD_STAGES).default('nouveau'),
    estimated_amount: zMoney().default(0),
    probability: zInt().min(0).max(100).default(20),
    lost_reason: zText().nullable(),
    source: z.enum(ACQUISITION_SOURCES).default('autre'),
    assigned_to: zFk('employees').nullable(),
    expected_close_date: zDate().nullable(),
    notes: zText().nullable(),
  },
  search: ['name', 'phone'],
  indexes: ['stage'],
});

export const ACTIVITY_TYPES = [
  'appel',
  'rdv',
  'metre',
  'relance',
  'email',
  'whatsapp',
  'note',
  'tache',
] as const;

export const activities = defineEntity({
  table: 'activities',
  label: { one: 'Activité', many: 'Activités' },
  resource: 'leads',
  shape: {
    type: z.enum(ACTIVITY_TYPES),
    subject: zText().min(2),
    description: zText().nullable(),
    client_id: zFk('clients').nullable(),
    lead_id: zFk('leads').nullable(),
    project_id: zFk('projects').nullable(),
    assigned_to: zFk('users').nullable(),
    due_at: zTimestamp().nullable(),
    done_at: zTimestamp().nullable(),
  },
  search: ['subject'],
  indexes: ['type', 'due_at'],
});
