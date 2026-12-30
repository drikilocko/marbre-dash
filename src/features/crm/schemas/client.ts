import { z } from 'zod';
import { ACQUISITION_SOURCES, CLIENT_TYPES, entities, type Client, type InputOf } from '@/domain';
import { normalizeTag } from '../api/crmLogic';

const base = entities.clients.input.shape;
const optionalText = z.string().trim().max(200);

/** Formulaire client (wizard 3 étapes), dérivé du schéma `clients`. */
export const clientFormSchema = z.object({
  type: z.enum(CLIENT_TYPES),
  name: base.name,
  company: optionalText,
  phone: base.phone,
  phone2: optionalText,
  email: z.union([z.literal(''), z.string().trim().email('E-mail invalide')]),
  city: z.string().trim().min(2, 'Ville requise'),
  district: optionalText,
  address: optionalText,
  site_address: optionalText,
  contact_name: optionalText,
  contact_role: optionalText,
  contact_phone: optionalText,
  nif: optionalText,
  rccm: optionalText,
  payment_terms_days: z.number().int().min(0).max(180),
  credit_limit: z.number().int().min(0),
  source: z.enum(ACQUISITION_SOURCES),
  tags: z.string(),
  status: z.enum(['actif', 'inactif', 'prospect']),
  notes: optionalText,
});
export type ClientFormValues = z.infer<typeof clientFormSchema>;

export const STEP_FIELDS = {
  identity: ['type', 'name', 'company', 'phone', 'phone2', 'email'],
  address: [
    'city',
    'district',
    'address',
    'site_address',
    'contact_name',
    'contact_role',
    'contact_phone',
  ],
  terms: ['nif', 'rccm', 'payment_terms_days', 'credit_limit', 'source', 'tags', 'status', 'notes'],
} as const satisfies Record<string, readonly (keyof ClientFormValues)[]>;

export const EMPTY_CLIENT_FORM: ClientFormValues = {
  type: 'particulier',
  name: '',
  company: '',
  phone: '+228 ',
  phone2: '',
  email: '',
  city: 'Lomé',
  district: '',
  address: '',
  site_address: '',
  contact_name: '',
  contact_role: '',
  contact_phone: '',
  nif: '',
  rccm: '',
  payment_terms_days: 0,
  credit_limit: 0,
  source: 'bouche_a_oreille',
  tags: '',
  status: 'actif',
  notes: '',
};

const orNull = (s: string) => (s.trim() ? s.trim() : null);

export function parseTags(s: string): string[] {
  return [...new Set(s.split(',').map(normalizeTag).filter(Boolean))];
}

/** Valeurs du formulaire → saisie `clients` (sans code). */
export function toClientInput(v: ClientFormValues): Omit<InputOf<'clients'>, 'code'> {
  return {
    type: v.type,
    name: v.name.trim(),
    company: orNull(v.company),
    phone: v.phone.trim(),
    phone2: orNull(v.phone2),
    email: orNull(v.email),
    city: v.city.trim(),
    district: orNull(v.district),
    address: orNull(v.address),
    nif: orNull(v.nif),
    rccm: orNull(v.rccm),
    payment_terms_days: v.payment_terms_days,
    credit_limit: v.credit_limit,
    source: v.source,
    tags: parseTags(v.tags),
    status: v.status,
    notes: orNull(v.notes),
  };
}

export function fromClient(c: Client): ClientFormValues {
  return {
    ...EMPTY_CLIENT_FORM,
    type: c.type,
    name: c.name,
    company: c.company ?? '',
    phone: c.phone,
    phone2: c.phone2 ?? '',
    email: c.email ?? '',
    city: c.city,
    district: c.district ?? '',
    address: c.address ?? '',
    nif: c.nif ?? '',
    rccm: c.rccm ?? '',
    payment_terms_days: c.payment_terms_days,
    credit_limit: c.credit_limit,
    source: c.source,
    tags: c.tags.join(', '),
    status: c.status,
    notes: c.notes ?? '',
  };
}
