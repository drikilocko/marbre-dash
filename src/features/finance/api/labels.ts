import { EXPENSE_CATEGORY_LABELS, type CashAccount, type Transaction } from '@/domain';
import { TRANSACTION_CATEGORY_LABELS } from './syscohada';

export const ACCOUNT_TYPE_LABELS: Record<CashAccount['type'], string> = {
  caisse: 'Caisse',
  banque: 'Banque',
  mobile_money: 'Mobile Money',
};

export const TRANSACTION_TYPE_LABELS: Record<Transaction['type'], string> = {
  encaissement: 'Encaissement',
  decaissement: 'Décaissement',
  virement_interne: 'Virement interne',
};

/** Toutes les catégories de mouvements (flux d'exploitation + dépenses). */
export const ALL_CATEGORY_LABELS: Record<string, string> = {
  ...TRANSACTION_CATEGORY_LABELS,
  ...EXPENSE_CATEGORY_LABELS,
};

export const categoryLabel = (c: string | null | undefined) => (c ? (ALL_CATEGORY_LABELS[c] ?? c) : '—');
