import type { DataSource } from '@/data';
import type { CashAccount, InputOf, Transaction } from '@/domain';

/**
 * Règles de trésorerie : chaque mouvement met à jour le solde du (des) compte(s) concerné(s).
 * Le solde stocké (`cash_accounts.balance`) reste ainsi cohérent avec les mouvements.
 */

/** Effet d'un mouvement sur un compte donné (signé). */
export function balanceEffect(
  tx: Pick<Transaction, 'type' | 'amount' | 'cash_account_id' | 'counterpart_account_id'>,
  accountId: string,
): number {
  if (tx.type === 'encaissement') return tx.cash_account_id === accountId ? tx.amount : 0;
  if (tx.type === 'decaissement') return tx.cash_account_id === accountId ? -tx.amount : 0;
  if (tx.cash_account_id === accountId) return -tx.amount;
  if (tx.counterpart_account_id === accountId) return tx.amount;
  return 0;
}

/** Solde recalculé : solde d'ouverture + mouvements. */
export function recomputeBalance(
  account: Pick<CashAccount, 'id' | 'opening_balance'>,
  transactions: Pick<Transaction, 'type' | 'amount' | 'cash_account_id' | 'counterpart_account_id'>[],
): number {
  return transactions.reduce((s, t) => s + balanceEffect(t, account.id), account.opening_balance);
}

async function applyEffect(ds: DataSource, tx: Transaction, sign: 1 | -1) {
  const ids = [tx.cash_account_id, tx.counterpart_account_id].filter((x): x is string => !!x);
  for (const id of new Set(ids)) {
    const acc = await ds.repo('cash_accounts').get(id);
    if (!acc) continue;
    const delta = balanceEffect(tx, id) * sign;
    if (delta) await ds.repo('cash_accounts').update(id, { balance: acc.balance + delta });
  }
}

export async function createTransaction(ds: DataSource, input: InputOf<'transactions'>) {
  if (input.type === 'virement_interne' && (!input.counterpart_account_id || input.counterpart_account_id === input.cash_account_id))
    throw new Error('Choisissez un compte destinataire différent du compte source.');
  const tx = await ds.repo('transactions').create(input);
  await applyEffect(ds, tx, 1);
  return tx;
}

/** Suppression logique d'un mouvement : le solde est corrigé ; `restoreTransaction` l'annule. */
export async function removeTransaction(ds: DataSource, tx: Transaction) {
  await ds.repo('transactions').remove(tx.id);
  await applyEffect(ds, tx, -1);
}

export async function restoreTransaction(ds: DataSource, tx: Transaction) {
  const restored = await ds.repo('transactions').restore(tx.id);
  await applyEffect(ds, restored, 1);
}

/** Dépense : enregistrée, puis décaissée du compte choisi (mouvement lié). */
export async function createExpense(ds: DataSource, input: InputOf<'expenses'>) {
  const expense = await ds.repo('expenses').create(input);
  if (expense.cash_account_id) {
    await createTransaction(ds, {
      cash_account_id: expense.cash_account_id,
      type: 'decaissement',
      amount: expense.amount,
      occurred_at: expense.expense_date,
      label: expense.label,
      category: expense.category,
      reference: expense.reference,
      expense_id: expense.id,
    });
  }
  return expense;
}

/** Marque des mouvements comme rapprochés (ou non) avec le relevé bancaire. */
export async function setReconciled(ds: DataSource, ids: string[], reconciled: boolean) {
  for (const id of ids) await ds.repo('transactions').update(id, { reconciled });
}
