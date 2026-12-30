import { z } from 'zod';
import {
  defineEntity,
  finishSchema,
  unitSchema,
  zDate,
  zDecimal,
  zFk,
  zId,
  zInt,
  zMm,
  zMoney,
  zText,
  zTimestamp,
} from './common';

export const MATERIAL_FAMILIES = [
  'marbre',
  'granit',
  'travertin',
  'onyx',
  'quartz',
  'ceramique',
  'pierre_locale',
] as const;
export const MATERIAL_FAMILY_LABELS: Record<(typeof MATERIAL_FAMILIES)[number], string> = {
  marbre: 'Marbre',
  granit: 'Granit',
  travertin: 'Travertin',
  onyx: 'Onyx',
  quartz: 'Quartz',
  ceramique: 'Céramique grand format',
  pierre_locale: 'Pierre locale',
};

export const materials = defineEntity({
  table: 'materials',
  label: { one: 'Matière', many: 'Matières' },
  resource: 'stock',
  shape: {
    code: zText(),
    name: zText().min(2),
    family: z.enum(MATERIAL_FAMILIES),
    origin: zText(),
    finishes: z.array(finishSchema).default(['poli']),
    thicknesses_mm: z.array(z.number().int()).default([20, 30]),
    /** Prix d'achat : visible seulement avec `costs.view`. */
    purchase_price_m2: zMoney(),
    sale_price_m2: zMoney(),
    /** Coût moyen unitaire pondéré (CMUP) au m². */
    cmup_m2: zMoney().default(0),
    color: zText().nullable(),
    photo_url: zText().nullable(),
    min_stock_m2: zDecimal().default(0),
    is_active: z.boolean().default(true),
  },
  search: ['code', 'name', 'origin'],
  indexes: ['family'],
  unique: ['code'],
});

export const warehousesLocations = defineEntity({
  table: 'warehouses_locations',
  label: { one: 'Emplacement', many: 'Emplacements' },
  resource: 'stock',
  shape: {
    code: zText(),
    name: zText(),
    type: z.enum(['chevalet', 'rack', 'zone', 'depot']),
    capacity: zInt().nullable(),
    is_active: z.boolean().default(true),
  },
  search: ['code', 'name'],
  unique: ['code'],
});

export const blocks = defineEntity({
  table: 'blocks',
  label: { one: 'Bloc', many: 'Blocs' },
  resource: 'stock',
  shape: {
    code: zText(),
    material_id: zFk('materials'),
    supplier_id: zFk('suppliers').nullable(),
    lot: zText(),
    length_mm: zMm(),
    width_mm: zMm(),
    height_mm: zMm(),
    weight_kg: zDecimal().nullable(),
    status: z.enum(['en_stock', 'en_debitage', 'debite']).default('en_stock'),
    received_at: zDate().nullable(),
    cost: zMoney().default(0),
    location_id: zFk('warehouses_locations').nullable(),
  },
  search: ['code', 'lot'],
  indexes: ['status'],
  unique: ['code'],
});

export const SLAB_STATUSES = ['disponible', 'reservee', 'en_decoupe', 'vendue', 'rebut'] as const;
export const SLAB_STATUS_LABELS: Record<(typeof SLAB_STATUSES)[number], string> = {
  disponible: 'Disponible',
  reservee: 'Réservée',
  en_decoupe: 'En découpe',
  vendue: 'Vendue',
  rebut: 'Rebut',
};

export const slabs = defineEntity({
  table: 'slabs',
  label: { one: 'Tranche', many: 'Tranches' },
  resource: 'stock',
  shape: {
    /** Identifiant imprimé sur le QR code. */
    code: zText(),
    material_id: zFk('materials'),
    block_id: zFk('blocks').nullable(),
    lot: zText(),
    length_mm: zMm(),
    width_mm: zMm(),
    thickness_mm: zMm(),
    /** m² calculés = L × l / 1 000 000 (arrondi 0,01). */
    area_m2: zDecimal(),
    finish: finishSchema.default('poli'),
    location_id: zFk('warehouses_locations').nullable(),
    status: z.enum(SLAB_STATUSES).default('disponible'),
    reserved_project_id: zFk('projects').nullable(),
    unit_cost: zMoney().default(0),
    photo_url: zText().nullable(),
    received_at: zDate().nullable(),
  },
  search: ['code', 'lot'],
  indexes: ['status'],
  unique: ['code'],
});

export const offcuts = defineEntity({
  table: 'offcuts',
  label: { one: 'Chute', many: 'Chutes' },
  resource: 'stock',
  shape: {
    code: zText(),
    material_id: zFk('materials'),
    slab_id: zFk('slabs').nullable(),
    length_mm: zMm(),
    width_mm: zMm(),
    thickness_mm: zMm(),
    area_m2: zDecimal(),
    location_id: zFk('warehouses_locations').nullable(),
    status: z.enum(['disponible', 'reservee', 'utilisee', 'rebut']).default('disponible'),
    notes: zText().nullable(),
  },
  search: ['code'],
  indexes: ['status', 'length_mm', 'width_mm'],
  unique: ['code'],
});

export const CONSUMABLE_CATEGORIES = [
  'colle',
  'mastic',
  'resine',
  'fixation',
  'evier',
  'vasque',
  'disque',
  'meule',
  'abrasif',
  'epi',
  'autre',
] as const;

export const consumables = defineEntity({
  table: 'consumables',
  label: { one: 'Consommable', many: 'Consommables' },
  resource: 'stock',
  shape: {
    code: zText(),
    name: zText().min(2),
    category: z.enum(CONSUMABLE_CATEGORIES),
    unit: unitSchema,
    quantity: zDecimal().default(0),
    alert_threshold: zDecimal().default(0),
    unit_cost: zMoney().default(0),
    supplier_id: zFk('suppliers').nullable(),
    location_id: zFk('warehouses_locations').nullable(),
  },
  search: ['code', 'name'],
  indexes: ['category'],
  unique: ['code'],
});

export const stockMovements = defineEntity({
  table: 'stock_movements',
  label: { one: 'Mouvement de stock', many: 'Mouvements de stock' },
  resource: 'stock',
  shape: {
    type: z.enum(['entree', 'sortie', 'transfert', 'ajustement']),
    item_type: z.enum(['slab', 'block', 'offcut', 'consumable', 'material']),
    item_id: zId(),
    material_id: zFk('materials').nullable(),
    quantity: zDecimal(),
    unit: unitSchema,
    unit_cost: zMoney().default(0),
    from_location_id: zFk('warehouses_locations').nullable(),
    to_location_id: zFk('warehouses_locations').nullable(),
    project_id: zFk('projects').nullable(),
    reference: zText().nullable(),
    moved_at: zTimestamp(),
    notes: zText().nullable(),
  },
  search: ['reference'],
  indexes: ['type', 'item_type', 'item_id', 'moved_at'],
});
