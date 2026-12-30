import { z } from 'zod';
import { defineEntity, paymentMethodSchema, zDate, zFk, zMoney, zText } from './common';

export const cashAccounts = defineEntity({
  table: 'cash_accounts',
  label: { one: 'Compte de trésorerie', many: 'Comptes de trésorerie' },
  resource: 'finance',
  shape: {
    name: zText().min(2),
    type: z.enum(['caisse', 'banque', 'mobile_money']),
    bank_name: zText().nullable(),
    account_number: zText().nullable(),
    opening_balance: zMoney().default(0),
    balance: zMoney().default(0),
    currency: zText().default('XOF'),
    is_active: z.boolean().default(true),
  },
  search: ['name', 'bank_name'],
});

export const transactions = defineEntity({
  table: 'transactions',
  label: { one: 'Mouvement de trésorerie', many: 'Mouvements de trésorerie' },
  resource: 'finance',
  shape: {
    cash_account_id: zFk('cash_accounts'),
    type: z.enum(['encaissement', 'decaissement', 'virement_interne']),
    amount: zMoney(),
    occurred_at: zDate(),
    label: zText(),
    category: zText().nullable(),
    reference: zText().nullable(),
    payment_id: zFk('payments').nullable(),
    expense_id: zFk('expenses').nullable(),
    supplier_invoice_id: zFk('supplier_invoices').nullable(),
    counterpart_account_id: zFk('cash_accounts').nullable(),
    reconciled: z.boolean().default(false),
  },
  search: ['label', 'reference'],
  indexes: ['occurred_at', 'type'],
});

export const EXPENSE_CATEGORIES = [
  'energie',
  'eau',
  'carburant',
  'loyer',
  'entretien',
  'sous_traitance',
  'transport',
  'telecom',
  'fournitures',
  'impots_taxes',
  'autre',
] as const;
export const EXPENSE_CATEGORY_LABELS: Record<(typeof EXPENSE_CATEGORIES)[number], string> = {
  energie: 'Énergie (CEET)',
  eau: 'Eau (TdE)',
  carburant: 'Carburant',
  loyer: 'Loyer',
  entretien: 'Entretien',
  sous_traitance: 'Sous-traitance',
  transport: 'Transport',
  telecom: 'Télécom / Internet',
  fournitures: 'Fournitures',
  impots_taxes: 'Impôts et taxes',
  autre: 'Autre',
};

export const expenses = defineEntity({
  table: 'expenses',
  label: { one: 'Dépense', many: 'Dépenses' },
  resource: 'finance',
  shape: {
    category: z.enum(EXPENSE_CATEGORIES),
    label: zText().min(2),
    amount: zMoney(),
    expense_date: zDate(),
    cash_account_id: zFk('cash_accounts').nullable(),
    supplier_id: zFk('suppliers').nullable(),
    project_id: zFk('projects').nullable(),
    payment_method: paymentMethodSchema.default('especes'),
    reference: zText().nullable(),
    /** Compte SYSCOHADA (paramétrable), ex. 605 « Autres achats ». */
    syscohada_account: zText().nullable(),
    notes: zText().nullable(),
  },
  search: ['label', 'reference'],
  indexes: ['category', 'expense_date'],
});
