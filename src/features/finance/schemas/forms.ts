import { z } from 'zod';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/domain';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date requise');
const amount = z.coerce
  .number({ invalid_type_error: 'Montant invalide' })
  .int('Montant entier en FCFA')
  .positive('Montant supérieur à 0');
const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v));
const optionalId = z
  .string()
  .transform((v) => (v === '' ? null : v))
  .nullable();

export const transactionFormSchema = z
  .object({
    type: z.enum(['encaissement', 'decaissement', 'virement_interne']),
    cash_account_id: z.string().uuid('Choisissez un compte'),
    counterpart_account_id: optionalId,
    amount,
    occurred_at: isoDate,
    label: z.string().trim().min(2, 'Libellé requis'),
    category: optionalText,
    reference: optionalText,
  })
  .refine((v) => v.type !== 'virement_interne' || (v.counterpart_account_id && v.counterpart_account_id !== v.cash_account_id), {
    message: 'Choisissez un compte destinataire différent',
    path: ['counterpart_account_id'],
  });
export type TransactionFormIn = z.input<typeof transactionFormSchema>;
export type TransactionFormOut = z.output<typeof transactionFormSchema>;

export const expenseFormSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  label: z.string().trim().min(2, 'Libellé requis'),
  amount,
  expense_date: isoDate,
  cash_account_id: optionalId,
  payment_method: z.enum(PAYMENT_METHODS),
  project_id: optionalId,
  supplier_id: optionalId,
  reference: optionalText,
  syscohada_account: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || /^\d{2,10}$/.test(v), 'Compte : 2 à 10 chiffres'),
  notes: optionalText,
});
export type ExpenseFormIn = z.input<typeof expenseFormSchema>;
export type ExpenseFormOut = z.output<typeof expenseFormSchema>;
