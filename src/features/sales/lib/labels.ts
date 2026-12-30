import type { BadgeTone } from '@/components/ui/badge';
import type { Invoice, Order, Quote } from '@/domain';
import { daysOverdue } from '../api/pricing';

export const ORDER_STATUS_LABELS: Record<Order['status'], string> = {
  confirmee: 'Confirmée',
  en_production: 'En production',
  prete: 'Prête',
  livree: 'Livrée',
  posee: 'Posée',
  annulee: 'Annulée',
};

export const INVOICE_TYPE_LABELS: Record<Invoice['type'], string> = {
  acompte: "Facture d'acompte",
  situation: 'Facture de situation',
  finale: 'Facture finale',
  avoir: 'Avoir',
};

export const QUOTE_STATUS_TONES: Record<Quote['status'], BadgeTone> = {
  brouillon: 'neutral',
  envoye: 'info',
  accepte: 'success',
  refuse: 'danger',
  expire: 'neutral',
};

export const ORDER_STATUS_TONES: Record<Order['status'], BadgeTone> = {
  confirmee: 'gold',
  en_production: 'info',
  prete: 'warning',
  livree: 'info',
  posee: 'success',
  annulee: 'neutral',
};

export const INVOICE_STATUS_TONES: Record<Invoice['status'], BadgeTone> = {
  brouillon: 'neutral',
  emise: 'info',
  partiellement_payee: 'warning',
  payee: 'success',
  en_retard: 'danger',
  annulee: 'neutral',
};

/** Statut affiché : une facture échue non soldée est « en retard », même si la base dit « émise ». */
export function effectiveInvoiceStatus(inv: Invoice, today: string): Invoice['status'] {
  if (
    (inv.status === 'emise' || inv.status === 'partiellement_payee') &&
    inv.due_date < today &&
    inv.amount_paid < inv.total
  )
    return 'en_retard';
  return inv.status;
}

export function isUnpaid(inv: Invoice): boolean {
  return (
    inv.status === 'emise' || inv.status === 'partiellement_payee' || inv.status === 'en_retard'
  );
}

export function overdueDays(inv: Invoice, today: string): number {
  return isUnpaid(inv) ? daysOverdue(inv.due_date, today) : 0;
}

/** Libellé d'un devis versionné : « DEV-2026-0012 · V2 ». */
export function quoteLabel(q: Pick<Quote, 'number' | 'version'>): string {
  return q.version > 1 ? `${q.number} · V${q.version}` : q.number;
}
