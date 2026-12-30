import { createColumnHelper } from '@tanstack/react-table';
import { Banknote, Building2, Landmark, Plus, Smartphone, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useList } from '@/data';
import { PAYMENT_METHOD_LABELS, type Invoice, type Payment } from '@/domain';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import { PERIOD_LABELS, periodRange } from '@/lib/period';
import { useUiStore } from '@/stores/ui';
import { PaymentDialog } from '../components/PaymentDialog';
import { useClientIndex } from '../hooks/useLookups';
import { isUnpaid } from '../lib/labels';

const col = createColumnHelper<Payment>();

export default function PaymentsPage() {
  const navigate = useNavigate();
  const period = useUiStore((s) => s.period);
  const range = periodRange(period).current;
  const payments = useList('payments', {
    ranges: [{ field: 'paid_at', gte: range.from, lte: range.to }],
    orderBy: { field: 'paid_at', direction: 'desc' },
  });
  const invoices = useList('invoices', {
    where: { status: ['emise', 'partiellement_payee', 'en_retard'] },
  });
  const credits = useList('credit_notes');
  const allInvoices = useList('invoices');
  const clients = useClientIndex();
  const [picking, setPicking] = useState(false);
  const [target, setTarget] = useState<Invoice | null>(null);

  const invoiceNumber = useMemo(
    () => new Map((allInvoices.data ?? []).map((i) => [i.id, i.number])),
    [allInvoices.data],
  );
  const creditOf = (id: string) =>
    (credits.data ?? [])
      .filter((c) => c.invoice_id === id && c.status !== 'rembourse')
      .reduce((s, c) => s + c.amount, 0);

  const rows = payments.data ?? [];
  const sum = (f: (p: Payment) => boolean) => rows.filter(f).reduce((s, p) => s + p.amount, 0);

  const columns = useMemo(
    () => [
      col.accessor('paid_at', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'secondary' },
      }),
      col.accessor((p) => clients.name(p.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'primary' },
      }),
      col.accessor((p) => (p.invoice_id ? (invoiceNumber.get(p.invoice_id) ?? '—') : '—'), {
        id: 'invoice',
        header: 'Facture',
        cell: (c) => <span className="num">{c.getValue()}</span>,
        meta: { mobile: 'hidden' },
      }),
      col.accessor((p) => PAYMENT_METHOD_LABELS[p.method], {
        id: 'method',
        header: 'Mode',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('reference', {
        header: 'Référence',
        cell: (c) => c.getValue() ?? '—',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('cheque_due_date', {
        header: 'Échéance chèque',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('amount', {
        header: 'Montant',
        cell: (c) => <span className="num font-medium">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients.map, invoiceNumber],
  );

  return (
    <div>
      <PageHeader
        title="Encaissements"
        description={`Paiements reçus — ${PERIOD_LABELS[period].toLowerCase()}.`}
        icon={Wallet}
        primaryAction={{
          label: 'Encaisser',
          icon: Plus,
          permission: 'payments.create',
          onClick: () => setPicking(true),
        }}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Espèces"
          icon={Banknote}
          value={formatMoney(
            sum((p) => p.method === 'especes'),
            { compact: true },
          )}
          loading={payments.isPending}
        />
        <StatCard
          label="Virements"
          icon={Building2}
          value={formatMoney(
            sum((p) => p.method === 'virement'),
            { compact: true },
          )}
          loading={payments.isPending}
        />
        <StatCard
          label="Chèques & effets"
          icon={Landmark}
          value={formatMoney(
            sum((p) => p.method === 'cheque' || p.method === 'effet'),
            { compact: true },
          )}
          loading={payments.isPending}
        />
        <StatCard
          label="Mobile Money"
          icon={Smartphone}
          value={formatMoney(
            sum((p) => p.method === 'mobile_money'),
            { compact: true },
          )}
          loading={payments.isPending}
        />
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={payments.isPending}
        error={payments.error}
        onRetry={() => void payments.refetch()}
        onRowClick={(p) => p.invoice_id && navigate(`/factures/${p.invoice_id}`)}
        exportFileName="encaissements"
        emptyState={
          <EmptyState
            icon={Wallet}
            title="Aucun encaissement sur la période"
            description="Changez la période en haut de l'écran ou encaissez une facture."
            action={
              <Button onClick={() => setPicking(true)}>
                <Plus /> Encaisser
              </Button>
            }
          />
        }
      />
      {picking && (
        <InvoicePicker
          invoices={(invoices.data ?? []).filter(isUnpaid)}
          clientName={clients.name}
          onClose={() => setPicking(false)}
          onPick={(i) => {
            setPicking(false);
            setTarget(i);
          }}
        />
      )}
      {target && (
        <PaymentDialog
          invoice={target}
          credited={creditOf(target.id)}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function InvoicePicker({
  invoices,
  clientName,
  onClose,
  onPick,
}: {
  invoices: Invoice[];
  clientName: (id: string) => string;
  onClose: () => void;
  onPick: (i: Invoice) => void;
}) {
  const [q, setQ] = useState('');
  const today = todayIso();
  const list = invoices
    .filter((i) => {
      const s = q.trim().toLowerCase();
      return (
        !s ||
        i.number.toLowerCase().includes(s) ||
        clientName(i.client_id).toLowerCase().includes(s)
      );
    })
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 30);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quelle facture est payée ?</DialogTitle>
          <DialogDescription>Les plus anciennes échéances en premier.</DialogDescription>
        </DialogHeader>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Client ou n° de facture"
          aria-label="Rechercher une facture"
          autoFocus
        />
        {list.length === 0 ? (
          <EmptyState title="Aucune facture à encaisser" />
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => onPick(i)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-control border border-border p-3 text-left text-sm hover:border-primary/50 hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{clientName(i.client_id)}</span>
                    <span
                      className={`num block text-xs ${i.due_date < today ? 'text-danger' : 'text-muted-foreground'}`}
                    >
                      {i.number} · échéance {formatDate(i.due_date)}
                    </span>
                  </span>
                  <span className="num shrink-0">{formatMoney(i.total - i.amount_paid)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
