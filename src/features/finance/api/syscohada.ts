import { z } from 'zod';
import type { CashAccount, Expense, Transaction } from '@/domain';

/**
 * Export comptable selon le plan SYSCOHADA révisé (OHADA).
 *
 * La correspondance des comptes est ENTIÈREMENT PARAMÉTRABLE : les valeurs ci-dessous ne sont
 * que des propositions par défaut, à faire valider par le comptable de l'entreprise.
 * Chaque mouvement de trésorerie produit une écriture équilibrée en partie double.
 */

export const TREASURY_TYPES = ['caisse', 'banque', 'mobile_money'] as const;
export type TreasuryType = (typeof TREASURY_TYPES)[number];

const accountCode = z.string().trim().regex(/^\d{2,10}$/, 'Numéro de compte : 2 à 10 chiffres');

export const syscohadaMappingSchema = z.object({
  /** Code journal par type de compte de trésorerie. */
  journals: z.record(z.enum(TREASURY_TYPES), z.string().trim().min(1).max(4)),
  /** Compte de trésorerie par type (571 caisse, 521 banque…). */
  treasury: z.record(z.enum(TREASURY_TYPES), accountCode),
  /** Compte d'un compte de trésorerie précis (id → compte), prioritaire sur le type. */
  accountOverrides: z.record(z.string(), accountCode).default({}),
  /** Contrepartie par catégorie de mouvement / de dépense. */
  categories: z.record(z.string(), accountCode),
  clients: accountCode,
  suppliers: accountCode,
  internalTransfer: accountCode,
  /** Compte d'attente pour un mouvement sans correspondance. */
  suspense: accountCode,
});
export type SyscohadaMapping = z.infer<typeof syscohadaMappingSchema>;

export const DEFAULT_SYSCOHADA_MAPPING: SyscohadaMapping = {
  journals: { caisse: 'CA', banque: 'BQ', mobile_money: 'MM' },
  treasury: { caisse: '571', banque: '521', mobile_money: '55' },
  accountOverrides: {},
  categories: {
    ventes: '411',
    achats: '401',
    salaires: '422',
    charges_sociales: '431',
    energie: '605',
    eau: '605',
    carburant: '605',
    loyer: '622',
    entretien: '624',
    sous_traitance: '611',
    transport: '61',
    telecom: '628',
    fournitures: '604',
    impots_taxes: '64',
    autre: '658',
  },
  clients: '411',
  suppliers: '401',
  internalTransfer: '585',
  suspense: '471',
};

/** Libellés des catégories de mouvements hors dépenses (pour l'écran de paramétrage). */
export const TRANSACTION_CATEGORY_LABELS: Record<string, string> = {
  ventes: 'Encaissements clients',
  achats: 'Règlements fournisseurs',
  salaires: 'Salaires nets',
  charges_sociales: 'CNSS et IRPP',
};

export interface JournalLine {
  date: string;
  journal: string;
  piece: string;
  account: string;
  label: string;
  debit: number;
  credit: number;
}

type Tx = Pick<
  Transaction,
  | 'id'
  | 'cash_account_id'
  | 'type'
  | 'amount'
  | 'occurred_at'
  | 'label'
  | 'category'
  | 'reference'
  | 'payment_id'
  | 'expense_id'
  | 'supplier_invoice_id'
  | 'counterpart_account_id'
>;

function treasuryAccount(
  acc: Pick<CashAccount, 'id' | 'type'> | undefined,
  m: SyscohadaMapping,
): string {
  if (!acc) return m.suspense;
  return m.accountOverrides[acc.id] ?? m.treasury[acc.type] ?? m.suspense;
}

/** Compte de contrepartie d'un mouvement. */
export function counterpartAccount(
  tx: Tx,
  m: SyscohadaMapping,
  expenseById: Map<string, Pick<Expense, 'category' | 'syscohada_account'>>,
): string {
  if (tx.expense_id) {
    const e = expenseById.get(tx.expense_id);
    if (e?.syscohada_account && /^\d{2,10}$/.test(e.syscohada_account)) return e.syscohada_account;
    if (e && m.categories[e.category]) return m.categories[e.category]!;
  }
  if (tx.payment_id) return m.clients;
  if (tx.supplier_invoice_id) return m.suppliers;
  if (tx.category && m.categories[tx.category]) return m.categories[tx.category]!;
  return m.suspense;
}

/**
 * Construit le journal (partie double) des mouvements de trésorerie.
 * - encaissement : débit trésorerie / crédit contrepartie ;
 * - décaissement : débit contrepartie / crédit trésorerie ;
 * - virement interne : débit compte destinataire / crédit compte source (via 585 si inconnu).
 */
export function buildJournal(
  transactions: Tx[],
  accounts: Pick<CashAccount, 'id' | 'type'>[],
  expenses: Pick<Expense, 'id' | 'category' | 'syscohada_account'>[],
  mapping: SyscohadaMapping,
): JournalLine[] {
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const expById = new Map(expenses.map((e) => [e.id, e]));
  const lines: JournalLine[] = [];
  const sorted = [...transactions].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id));
  for (const tx of sorted) {
    if (tx.amount <= 0) continue;
    const acc = accById.get(tx.cash_account_id);
    const journal = acc ? (mapping.journals[acc.type] ?? 'OD') : 'OD';
    const treasury = treasuryAccount(acc, mapping);
    const piece = tx.reference?.trim() || `MVT-${tx.id.slice(0, 8).toUpperCase()}`;
    const base = { date: tx.occurred_at, journal, piece, label: tx.label };
    if (tx.type === 'encaissement') {
      lines.push({ ...base, account: treasury, debit: tx.amount, credit: 0 });
      lines.push({ ...base, account: counterpartAccount(tx, mapping, expById), debit: 0, credit: tx.amount });
    } else if (tx.type === 'decaissement') {
      lines.push({ ...base, account: counterpartAccount(tx, mapping, expById), debit: tx.amount, credit: 0 });
      lines.push({ ...base, account: treasury, debit: 0, credit: tx.amount });
    } else {
      const dest = tx.counterpart_account_id ? accById.get(tx.counterpart_account_id) : undefined;
      lines.push({ ...base, account: dest ? treasuryAccount(dest, mapping) : mapping.internalTransfer, debit: tx.amount, credit: 0 });
      lines.push({ ...base, account: treasury, debit: 0, credit: tx.amount });
    }
  }
  return lines;
}

export function journalTotals(lines: JournalLine[]): { debit: number; credit: number; balanced: boolean } {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return { debit, credit, balanced: debit === credit };
}

export const JOURNAL_HEADERS = ['Date', 'Journal', 'N° pièce', 'Compte', 'Libellé', 'Débit', 'Crédit'] as const;

/** « 2026-12-29 » → « 29/12/2026 » (format attendu par les logiciels comptables). */
export function frenchDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function csvCell(v: string | number, sep: string): string {
  const s = String(v);
  return s.includes(sep) || s.includes('"') || /[\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV (séparateur « ; » par défaut, compatible Excel français), BOM UTF-8, fins de ligne CRLF. */
export function journalToCsv(lines: JournalLine[], sep = ';'): string {
  const rows = [
    JOURNAL_HEADERS.join(sep),
    ...lines.map((l) =>
      [frenchDate(l.date), l.journal, l.piece, l.account, l.label, l.debit || '', l.credit || '']
        .map((c) => csvCell(c, sep))
        .join(sep),
    ),
  ];
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

/** Fusionne une correspondance enregistrée (éventuellement partielle) avec les défauts. */
export function mergeMapping(saved: unknown): SyscohadaMapping {
  const base = DEFAULT_SYSCOHADA_MAPPING;
  if (!saved || typeof saved !== 'object') return base;
  const s = saved as Partial<SyscohadaMapping>;
  const merged = {
    ...base,
    ...s,
    journals: { ...base.journals, ...(s.journals ?? {}) },
    treasury: { ...base.treasury, ...(s.treasury ?? {}) },
    accountOverrides: { ...(s.accountOverrides ?? {}) },
    categories: { ...base.categories, ...(s.categories ?? {}) },
  };
  const parsed = syscohadaMappingSchema.safeParse(merged);
  return parsed.success ? parsed.data : base;
}
