import { z } from 'zod';
import {
  defineEntity,
  finishSchema,
  paymentMethodSchema,
  unitSchema,
  zDate,
  zDecimal,
  zFk,
  zInt,
  zMm,
  zMoney,
  zText,
} from './common';

export const QUOTE_STATUSES = ['brouillon', 'envoye', 'accepte', 'refuse', 'expire'] as const;
export const QUOTE_STATUS_LABELS: Record<(typeof QUOTE_STATUSES)[number], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré',
};

export const quotes = defineEntity({
  table: 'quotes',
  label: { one: 'Devis', many: 'Devis' },
  resource: 'quotes',
  shape: {
    number: zText(),
    client_id: zFk('clients'),
    lead_id: zFk('leads').nullable(),
    version: zInt().min(1).default(1),
    parent_quote_id: zFk('quotes').nullable(),
    status: z.enum(QUOTE_STATUSES).default('brouillon'),
    issue_date: zDate(),
    valid_until: zDate(),
    site_address: zText().nullable(),
    subtotal: zMoney(),
    discount: zMoney().default(0),
    tax_rate: zDecimal().default(18),
    tax_amount: zMoney(),
    total: zMoney(),
    /** Coût de revient : visible seulement avec la permission `costs.view`. */
    cost_total: zMoney().default(0),
    waste_rate: zDecimal().default(10),
    sales_rep_id: zFk('employees').nullable(),
    notes: zText().nullable(),
  },
  search: ['number', 'site_address'],
  indexes: ['status', 'issue_date'],
  unique: ['number,version'],
});

export const QUOTE_LINE_KINDS = [
  'matiere',
  'faconnage',
  'chant',
  'decoupe',
  'credence',
  'pose',
  'transport',
  'autre',
] as const;

export const quoteLines = defineEntity({
  table: 'quote_lines',
  label: { one: 'Ligne de devis', many: 'Lignes de devis' },
  resource: 'quotes',
  shape: {
    quote_id: zFk('quotes'),
    position: zInt().nonnegative(),
    kind: z.enum(QUOTE_LINE_KINDS),
    material_id: zFk('materials').nullable(),
    description: zText(),
    finish: finishSchema.nullable(),
    thickness_mm: zMm().nullable(),
    length_mm: zMm().nullable(),
    width_mm: zMm().nullable(),
    quantity: zDecimal(),
    unit: unitSchema,
    unit_price: zMoney(),
    unit_cost: zMoney().default(0),
    discount_rate: zDecimal().default(0),
    total: zMoney(),
  },
});

export const ORDER_STATUSES = [
  'confirmee',
  'en_production',
  'prete',
  'livree',
  'posee',
  'annulee',
] as const;

export const orders = defineEntity({
  table: 'orders',
  label: { one: 'Commande', many: 'Commandes' },
  resource: 'orders',
  shape: {
    number: zText(),
    quote_id: zFk('quotes').nullable(),
    client_id: zFk('clients'),
    status: z.enum(ORDER_STATUSES).default('confirmee'),
    order_date: zDate(),
    expected_date: zDate().nullable(),
    deposit_amount: zMoney().default(0),
    total: zMoney(),
    notes: zText().nullable(),
  },
  search: ['number'],
  indexes: ['status', 'order_date'],
  unique: ['number'],
});

export const INVOICE_TYPES = ['acompte', 'situation', 'finale', 'avoir'] as const;
export const INVOICE_STATUSES = [
  'brouillon',
  'emise',
  'partiellement_payee',
  'payee',
  'en_retard',
  'annulee',
] as const;
export const INVOICE_STATUS_LABELS: Record<(typeof INVOICE_STATUSES)[number], string> = {
  brouillon: 'Brouillon',
  emise: 'Émise',
  partiellement_payee: 'Partiellement payée',
  payee: 'Payée',
  en_retard: 'En retard',
  annulee: 'Annulée',
};

export const invoices = defineEntity({
  table: 'invoices',
  label: { one: 'Facture', many: 'Factures' },
  resource: 'invoices',
  shape: {
    number: zText(),
    client_id: zFk('clients'),
    order_id: zFk('orders').nullable(),
    project_id: zFk('projects').nullable(),
    type: z.enum(INVOICE_TYPES).default('finale'),
    status: z.enum(INVOICE_STATUSES).default('brouillon'),
    issue_date: zDate(),
    due_date: zDate(),
    subtotal: zMoney(),
    tax_rate: zDecimal().default(18),
    tax_amount: zMoney(),
    total: zMoney(),
    amount_paid: zMoney().default(0),
    reminder_level: zInt().min(0).default(0),
    notes: zText().nullable(),
  },
  search: ['number'],
  indexes: ['status', 'issue_date', 'due_date'],
  unique: ['number'],
});

export const invoiceLines = defineEntity({
  table: 'invoice_lines',
  label: { one: 'Ligne de facture', many: 'Lignes de facture' },
  resource: 'invoices',
  shape: {
    invoice_id: zFk('invoices'),
    position: zInt().nonnegative(),
    description: zText(),
    quantity: zDecimal(),
    unit: unitSchema,
    unit_price: zMoney(),
    tax_rate: zDecimal().default(18),
    total: zMoney(),
  },
});

export const payments = defineEntity({
  table: 'payments',
  label: { one: 'Encaissement', many: 'Encaissements' },
  resource: 'payments',
  shape: {
    invoice_id: zFk('invoices').nullable(),
    client_id: zFk('clients'),
    amount: zMoney(),
    method: paymentMethodSchema,
    paid_at: zDate(),
    reference: zText().nullable(),
    cheque_due_date: zDate().nullable(),
    cash_account_id: zFk('cash_accounts').nullable(),
    notes: zText().nullable(),
  },
  search: ['reference'],
  indexes: ['paid_at', 'method'],
});

export const creditNotes = defineEntity({
  table: 'credit_notes',
  label: { one: 'Avoir', many: 'Avoirs' },
  resource: 'invoices',
  shape: {
    number: zText(),
    invoice_id: zFk('invoices'),
    client_id: zFk('clients'),
    issue_date: zDate(),
    amount: zMoney(),
    reason: zText(),
    status: z.enum(['emis', 'impute', 'rembourse']).default('emis'),
  },
  search: ['number'],
  unique: ['number'],
});
