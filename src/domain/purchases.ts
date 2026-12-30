import { z } from 'zod';
import { defineEntity, unitSchema, zDate, zDecimal, zFk, zInt, zMoney, zText } from './common';

export const suppliers = defineEntity({
  table: 'suppliers',
  label: { one: 'Fournisseur', many: 'Fournisseurs' },
  resource: 'suppliers',
  shape: {
    code: zText(),
    name: zText().min(2),
    country: zText(),
    city: zText().nullable(),
    phone: zText().nullable(),
    email: z.string().email().nullable(),
    contact_name: zText().nullable(),
    nif: zText().nullable(),
    lead_time_days: zInt().nonnegative().default(30),
    rating: zInt().min(1).max(5).default(3),
    categories: z.array(z.string()).default([]),
    payment_terms_days: zInt().nonnegative().default(30),
    notes: zText().nullable(),
  },
  search: ['code', 'name', 'country', 'contact_name'],
  unique: ['code'],
});

export const PO_STATUSES = ['brouillon', 'envoye', 'partiellement_recu', 'recu', 'annule'] as const;

export const purchaseOrders = defineEntity({
  table: 'purchase_orders',
  label: { one: 'Bon de commande', many: 'Bons de commande' },
  resource: 'purchases',
  shape: {
    number: zText(),
    supplier_id: zFk('suppliers'),
    status: z.enum(PO_STATUSES).default('brouillon'),
    order_date: zDate(),
    expected_date: zDate().nullable(),
    currency: zText().default('XOF'),
    subtotal: zMoney(),
    /** Frais d'approche répartis sur le coût matière. */
    freight_cost: zMoney().default(0),
    customs_cost: zMoney().default(0),
    other_costs: zMoney().default(0),
    total: zMoney(),
    container_number: zText().nullable(),
    customs_status: z
      .enum(['non_applicable', 'en_transit', 'au_port', 'dedouane'])
      .default('non_applicable'),
    notes: zText().nullable(),
  },
  search: ['number', 'container_number'],
  indexes: ['status', 'order_date'],
  unique: ['number'],
});

export const poLines = defineEntity({
  table: 'po_lines',
  label: { one: 'Ligne de commande fournisseur', many: 'Lignes de commande fournisseur' },
  resource: 'purchases',
  shape: {
    purchase_order_id: zFk('purchase_orders'),
    material_id: zFk('materials').nullable(),
    consumable_id: zFk('consumables').nullable(),
    description: zText(),
    quantity: zDecimal(),
    unit: unitSchema,
    unit_price: zMoney(),
    received_quantity: zDecimal().default(0),
    total: zMoney(),
  },
});

export const receptions = defineEntity({
  table: 'receptions',
  label: { one: 'Réception', many: 'Réceptions' },
  resource: 'purchases',
  shape: {
    purchase_order_id: zFk('purchase_orders'),
    received_at: zDate(),
    received_by: zFk('employees').nullable(),
    is_partial: z.boolean().default(false),
    lines: z.array(z.object({ po_line_id: z.string().uuid(), quantity: z.number() })).default([]),
    notes: zText().nullable(),
  },
  indexes: ['received_at'],
});

export const supplierInvoices = defineEntity({
  table: 'supplier_invoices',
  label: { one: 'Facture fournisseur', many: 'Factures fournisseurs' },
  resource: 'purchases',
  shape: {
    number: zText(),
    supplier_id: zFk('suppliers'),
    purchase_order_id: zFk('purchase_orders').nullable(),
    issue_date: zDate(),
    due_date: zDate(),
    total: zMoney(),
    amount_paid: zMoney().default(0),
    status: z.enum(['a_payer', 'partiellement_payee', 'payee', 'en_retard']).default('a_payer'),
    notes: zText().nullable(),
  },
  search: ['number'],
  indexes: ['status', 'due_date'],
});
