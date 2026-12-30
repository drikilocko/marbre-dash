import { Badge } from '@/components/ui/badge';
import {
  INVOICE_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  type Invoice,
  type Order,
  type Quote,
} from '@/domain';
import {
  INVOICE_STATUS_TONES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  QUOTE_STATUS_TONES,
} from '../lib/labels';

export function QuoteStatusBadge({ status }: { status: Quote['status'] }) {
  return <Badge tone={QUOTE_STATUS_TONES[status]}>{QUOTE_STATUS_LABELS[status]}</Badge>;
}

export function OrderStatusBadge({ status }: { status: Order['status'] }) {
  return <Badge tone={ORDER_STATUS_TONES[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: Invoice['status'] }) {
  return <Badge tone={INVOICE_STATUS_TONES[status]}>{INVOICE_STATUS_LABELS[status]}</Badge>;
}
