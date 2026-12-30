import type { EntityName, PPE_ITEMS } from '@/domain';
import { todayIso } from '@/lib/format';
import { addDays } from '../lib/attendance';
import {
  INCIDENT_TYPE_LABELS,
  PPE_LABELS,
  SEVERITY_LABELS,
  TRAINING_TYPE_LABELS,
  VISIT_RESULT_LABELS,
  VISIT_TYPE_LABELS,
} from '../lib/labels';
import type { FieldDef } from './EntityFormDialog';

export type SafetyKind = 'ppe' | 'visit' | 'training' | 'incident';

const opts = (rec: Record<string, string>) =>
  Object.entries(rec).map(([value, label]) => ({ value, label }));

/** Durée de vie par défaut des EPI (jours) — simple pré-remplissage, modifiable à la saisie. */
const PPE_LIFETIME: Partial<Record<(typeof PPE_ITEMS)[number], number>> = {
  gants: 60,
  masque_anti_silice: 60,
  lunettes: 180,
  chaussures: 365,
  casque: 730,
};

export const SAFETY_FORMS: Record<
  SafetyKind,
  {
    entity: EntityName;
    title: string;
    fields: FieldDef[];
    defaults: () => Record<string, unknown>;
    transform?: (v: Record<string, unknown>) => Record<string, unknown>;
  }
> = {
  ppe: {
    entity: 'ppe_issues',
    title: 'Remise d’EPI',
    fields: [
      { name: 'employee_id', label: 'Employé', type: 'employee', required: true },
      {
        name: 'item',
        label: 'Équipement',
        type: 'select',
        required: true,
        options: opts(PPE_LABELS),
      },
      { name: 'quantity', label: 'Quantité', type: 'number', required: true },
      { name: 'issued_at', label: 'Remis le', type: 'date', required: true },
      {
        name: 'expiry_date',
        label: 'À remplacer le',
        type: 'date',
        hint: 'Calculé selon l’équipement si vide',
      },
      { name: 'notes', label: 'Notes', type: 'textarea', advanced: true },
    ],
    defaults: () => ({ item: 'gants', quantity: 1, issued_at: todayIso() }),
    transform: (v) => {
      if (v.expiry_date || !v.issued_at) return v;
      const life = PPE_LIFETIME[v.item as (typeof PPE_ITEMS)[number]];
      return life ? { ...v, expiry_date: addDays(String(v.issued_at), life) } : v;
    },
  },
  visit: {
    entity: 'medical_visits',
    title: 'Visite médicale',
    fields: [
      { name: 'employee_id', label: 'Employé', type: 'employee', required: true },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        required: true,
        options: opts(VISIT_TYPE_LABELS),
      },
      { name: 'visit_date', label: 'Date', type: 'date', required: true },
      {
        name: 'result',
        label: 'Résultat',
        type: 'select',
        required: true,
        options: opts(VISIT_RESULT_LABELS),
      },
      {
        name: 'next_visit_date',
        label: 'Prochaine visite',
        type: 'date',
        hint: 'Dans un an si vide',
      },
      { name: 'notes', label: 'Notes', type: 'textarea', advanced: true },
    ],
    defaults: () => ({ type: 'periodique', visit_date: todayIso(), result: 'apte' }),
    transform: (v) =>
      v.next_visit_date || !v.visit_date
        ? v
        : { ...v, next_visit_date: addDays(String(v.visit_date), 365) },
  },
  training: {
    entity: 'trainings',
    title: 'Formation / habilitation',
    fields: [
      { name: 'employee_id', label: 'Employé', type: 'employee', required: true },
      {
        name: 'title',
        label: 'Intitulé',
        type: 'text',
        required: true,
        placeholder: 'Habilitation cariste, CNC 5 axes…',
      },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        required: true,
        options: opts(TRAINING_TYPE_LABELS),
      },
      { name: 'obtained_at', label: 'Obtenue le', type: 'date', required: true },
      { name: 'expires_at', label: 'Expire le', type: 'date' },
      { name: 'provider', label: 'Organisme', type: 'text', advanced: true },
      { name: 'notes', label: 'Notes', type: 'textarea', advanced: true },
    ],
    defaults: () => ({ type: 'habilitation', obtained_at: todayIso() }),
  },
  incident: {
    entity: 'incidents',
    title: 'Déclarer un accident / incident',
    fields: [
      { name: 'employee_id', label: 'Employé concerné', type: 'employee' },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        required: true,
        options: opts(INCIDENT_TYPE_LABELS),
      },
      {
        name: 'severity',
        label: 'Gravité',
        type: 'select',
        required: true,
        options: opts(SEVERITY_LABELS),
      },
      { name: 'occurred_at', label: 'Date et heure', type: 'datetime', required: true },
      { name: 'location', label: 'Lieu', type: 'text', placeholder: 'Atelier, chantier…' },
      { name: 'lost_days', label: 'Jours d’arrêt', type: 'number' },
      { name: 'description', label: 'Que s’est-il passé ?', type: 'textarea', required: true },
      { name: 'actions', label: 'Actions correctives', type: 'textarea', advanced: true },
    ],
    defaults: () => ({
      type: 'accident_travail',
      severity: 'leger',
      occurred_at: new Date().toISOString(),
      lost_days: 0,
    }),
    transform: (v) => ({ ...v, lost_days: v.lost_days ?? 0 }),
  },
};
