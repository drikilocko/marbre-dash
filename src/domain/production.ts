import { z } from 'zod';
import {
  defineEntity,
  prioritySchema,
  zDate,
  zDecimal,
  zFk,
  zInt,
  zMoney,
  zText,
  zTimestamp,
} from './common';

export const workOrders = defineEntity({
  table: 'work_orders',
  label: { one: 'Ordre de fabrication', many: 'Ordres de fabrication' },
  resource: 'production',
  shape: {
    number: zText(),
    project_id: zFk('projects').nullable(),
    order_id: zFk('orders').nullable(),
    status: z.enum(['planifie', 'en_cours', 'en_pause', 'termine', 'annule']).default('planifie'),
    priority: prioritySchema.default('normale'),
    planned_start: zDate().nullable(),
    planned_end: zDate().nullable(),
    actual_end: zDate().nullable(),
    notes: zText().nullable(),
  },
  search: ['number'],
  indexes: ['status', 'planned_start'],
  unique: ['number'],
});

export const OPERATION_TYPES = [
  'debitage',
  'decoupe',
  'faconnage',
  'polissage',
  'finition',
  'controle_qualite',
  'emballage',
] as const;
export const OPERATION_TYPE_LABELS: Record<(typeof OPERATION_TYPES)[number], string> = {
  debitage: 'Débitage',
  decoupe: 'Découpe CNC / disque',
  faconnage: 'Façonnage des chants',
  polissage: 'Polissage',
  finition: 'Finition',
  controle_qualite: 'Contrôle qualité',
  emballage: 'Emballage',
};

export const operations = defineEntity({
  table: 'operations',
  label: { one: 'Opération', many: 'Opérations' },
  resource: 'production',
  shape: {
    work_order_id: zFk('work_orders'),
    type: z.enum(OPERATION_TYPES),
    machine_id: zFk('machines').nullable(),
    operator_id: zFk('employees').nullable(),
    status: z.enum(['en_attente', 'en_cours', 'termine', 'bloque']).default('en_attente'),
    sequence: zInt().nonnegative(),
    planned_minutes: zInt().nonnegative().default(60),
    actual_minutes: zInt().nonnegative().nullable(),
    started_at: zTimestamp().nullable(),
    finished_at: zTimestamp().nullable(),
    notes: zText().nullable(),
  },
  indexes: ['status', 'type'],
});

export const MACHINE_TYPES = [
  'pont_scie',
  'cnc',
  'waterjet',
  'polisseuse',
  'chanfreineuse',
  'autre',
] as const;
export const MACHINE_TYPE_LABELS: Record<(typeof MACHINE_TYPES)[number], string> = {
  pont_scie: 'Pont-scie',
  cnc: 'CNC',
  waterjet: 'Waterjet',
  polisseuse: 'Polisseuse',
  chanfreineuse: 'Chanfreineuse',
  autre: 'Autre',
};

export const machines = defineEntity({
  table: 'machines',
  label: { one: 'Machine', many: 'Machines' },
  resource: 'machines',
  shape: {
    code: zText(),
    name: zText().min(2),
    type: z.enum(MACHINE_TYPES),
    brand: zText().nullable(),
    model: zText().nullable(),
    serial_number: zText().nullable(),
    purchase_date: zDate().nullable(),
    hours_counter: zInt().nonnegative().default(0),
    status: z
      .enum(['en_service', 'en_maintenance', 'en_panne', 'hors_service'])
      .default('en_service'),
    next_maintenance_date: zDate().nullable(),
    location: zText().nullable(),
  },
  search: ['code', 'name', 'brand'],
  indexes: ['type', 'status'],
  unique: ['code'],
});

export const maintenance = defineEntity({
  table: 'maintenance',
  label: { one: 'Maintenance', many: 'Maintenances' },
  resource: 'machines',
  shape: {
    machine_id: zFk('machines'),
    type: z.enum(['preventive', 'corrective', 'panne']),
    scheduled_date: zDate(),
    done_date: zDate().nullable(),
    description: zText(),
    cost: zMoney().default(0),
    downtime_hours: zDecimal().default(0),
    technician: zText().nullable(),
    status: z.enum(['planifiee', 'realisee', 'annulee']).default('planifiee'),
  },
  indexes: ['scheduled_date', 'status'],
});

export const timeEntries = defineEntity({
  table: 'time_entries',
  label: { one: 'Temps pointé', many: 'Temps pointés' },
  resource: 'production',
  shape: {
    employee_id: zFk('employees'),
    project_id: zFk('projects').nullable(),
    operation_id: zFk('operations').nullable(),
    work_date: zDate(),
    minutes: zInt().positive(),
    activity: zText().nullable(),
    notes: zText().nullable(),
  },
  indexes: ['work_date'],
});

export const nonConformities = defineEntity({
  table: 'non_conformities',
  label: { one: 'Non-conformité', many: 'Non-conformités' },
  resource: 'production',
  shape: {
    work_order_id: zFk('work_orders').nullable(),
    slab_id: zFk('slabs').nullable(),
    type: z.enum(['casse', 'defaut_matiere', 'erreur_cote', 'finition', 'autre']),
    description: zText(),
    cost: zMoney().default(0),
    detected_at: zDate(),
    responsible_id: zFk('employees').nullable(),
  },
  indexes: ['detected_at', 'type'],
});
