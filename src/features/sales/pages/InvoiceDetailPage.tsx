import { BellRing, FileMinus, Printer, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  notify,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useEntity, useList } from '@/data';
import { PAYMENT_METHOD_LABELS, UNIT_LABELS, type Invoice } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { daysOverdue, invoiceBalance } from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { BusinessDocument } from '../components/BusinessDocument';
import { NumberInput } from '../components/NumberInput';
import { PaymentDialog } from '../components/PaymentDialog';
import { PrintSheet } from '../components/PrintSheet';
import { InvoiceStatusBadge } from '../components/StatusBadge';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { INVOICE_TYPE_LABELS, effectiveInvoiceStatus } from '../lib/labels';

export default function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const canRemind = usePermission('invoices.update');
  const canCredit = usePermission('invoices.create');
  const invoice = useEntity('invoices', id);
  const lines = useList('invoice_lines', {
    where: { invoice_id: id },
    orderBy: { field: 'position' },
  });
  const payments = useList('payments', {
    where: { invoice_id: id },
    orderBy: { field: 'paid_at' },
  });
  const credits = useList('credit_notes', { where: { invoice_id: id } });
  const client = useEntity('clients', invoice.data?.client_id);
  const order = useEntity('orders', invoice.data?.order_id);
  const [paying, setPaying] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [crediting, setCrediting] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = todayIso();

  if (invoice.isPending) return <LoadingState rows={6} />;
  if (invoice.isError)
    return <ErrorState error={invoice.error} onRetry={() => void invoice.refetch()} />;
  if (!invoice.data)
    return (
      <EmptyState
        icon={Receipt}
        title="Facture introuvable"
        action={
          <Button asChild variant="outline">
            <Link to="/factures">Retour aux factures</Link>
          </Button>
        }
      />
    );
  const inv = invoice.data;
  const credited = (credits.data ?? [])
    .filter((c) => c.status !== 'rembourse')
    .reduce((s, c) => s + c.amount, 0);
  const balance = invoiceBalance(inv, credited);
  const status = effectiveInvoiceStatus(inv, today);
  const late = balance > 0 ? daysOverdue(inv.due_date, today) : 0;

  const remind = async () => {
    setBusy(true);
    try {
      await service.remind(inv, today);
      notify.success(`Relance n° ${inv.reminder_level + 1} enregistrée`);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={`${INVOICE_TYPE_LABELS[inv.type]} ${inv.number}`}
        icon={Receipt}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <InvoiceStatusBadge status={status} />
            {client.data && (
              <Link to={`/clients/${client.data.id}`} className="text-primary-ink hover:underline">
                {client.data.name}
              </Link>
            )}
            <span>
              · émise le {formatDate(inv.issue_date)} · échéance {formatDate(inv.due_date)}
              {late > 0 && <span className="text-danger"> (+{formatNumber(late)} j)</span>}
            </span>
          </span>
        }
        primaryAction={
          balance > 0
            ? {
                label: 'Encaisser',
                icon: Wallet,
                permission: 'payments.create',
                onClick: () => setPaying(true),
              }
            : undefined
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setPrinting(true)}>
              <Printer /> Aperçu PDF
            </Button>
            {canRemind && late > 0 && (
              <Button variant="outline" loading={busy} onClick={() => void remind()}>
                <BellRing /> Relancer (R{inv.reminder_level + 1})
              </Button>
            )}
            {canCredit && inv.total - credited > 0 && (
              <Button variant="outline" onClick={() => setCrediting(true)}>
                <FileMinus /> Avoir
              </Button>
            )}
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total TTC"
          value={formatMoney(inv.total)}
          hint={`dont TVA ${formatMoney(inv.tax_amount)}`}
        />
        <StatCard
          label="Encaissé"
          value={formatMoney(inv.amount_paid)}
          hint={credited ? `avoirs ${formatMoney(credited)}` : undefined}
        />
        <StatCard label="Reste dû" value={formatMoney(balance)} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Lignes</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {lines.isPending ? (
              <LoadingState rows={3} />
            ) : lines.isError ? (
              <ErrorState error={lines.error} onRetry={() => void lines.refetch()} />
            ) : (
              <ul className="divide-y divide-border">
                {(lines.data ?? []).map((l) => (
                  <li
                    key={l.id}
                    className="flex items-start justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p>{l.description}</p>
                      <p className="num text-xs text-muted-foreground">
                        {formatNumber(l.quantity, l.unit === 'u' || l.unit === 'forfait' ? 0 : 2)}{' '}
                        {UNIT_LABELS[l.unit]} × {formatMoney(l.unit_price)}
                      </p>
                    </div>
                    <span className="num shrink-0">{formatMoney(l.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Encaissements</CardTitle>
            </CardHeader>
            <CardContent>
              {payments.isPending ? (
                <LoadingState rows={2} />
              ) : (payments.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun encaissement.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {(payments.data ?? []).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span>
                        {formatDate(p.paid_at)} · {PAYMENT_METHOD_LABELS[p.method]}
                        {p.reference && (
                          <span className="text-muted-foreground"> · {p.reference}</span>
                        )}
                      </span>
                      <span className="num font-medium">{formatMoney(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {(credits.data ?? []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Avoirs</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2 text-sm">
                  {(credits.data ?? []).map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2">
                      <span>
                        <span className="num">{c.number}</span> · {c.reason}
                      </span>
                      <span className="num">- {formatMoney(c.amount)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {order.data && (
            <Card className="p-4 text-sm">
              <span className="text-muted-foreground">Commande </span>
              <Link
                to={`/commandes/${order.data.id}`}
                className="num text-primary-ink hover:underline"
              >
                {order.data.number}
              </Link>
            </Card>
          )}
        </div>
      </div>

      {paying && (
        <PaymentDialog invoice={inv} credited={credited} onClose={() => setPaying(false)} />
      )}
      {crediting && (
        <CreditNoteDialog
          invoice={inv}
          max={inv.total - credited}
          onClose={() => setCrediting(false)}
          onConfirm={async (amount, reason) => {
            try {
              const n = await service.createCreditNote(
                inv,
                { amount, reason, issueDate: today },
                today,
              );
              notify.success(`Avoir ${n.number} émis`, formatMoney(n.amount));
              setCrediting(false);
            } catch (e) {
              notify.error(e, 'Avoir impossible');
            }
          }}
        />
      )}
      {printing && (
        <PrintSheet title={`Facture ${inv.number}`} onClose={() => setPrinting(false)}>
          <BusinessDocument
            company={settings.company}
            heading={INVOICE_TYPE_LABELS[inv.type].toUpperCase()}
            number={inv.number}
            meta={[
              { label: 'Date', value: formatDate(inv.issue_date) },
              { label: 'Échéance', value: formatDate(inv.due_date) },
              ...(order.data ? [{ label: 'Commande', value: order.data.number }] : []),
            ]}
            client={client.data ?? null}
            lines={lines.data ?? []}
            totals={[
              { label: 'Total HT', value: inv.subtotal },
              { label: `TVA ${formatNumber(inv.tax_rate, 0)} %`, value: inv.tax_amount },
              { label: 'Total TTC', value: inv.total, strong: true },
              ...(inv.amount_paid > 0 ? [{ label: 'Déjà réglé', value: -inv.amount_paid }] : []),
              ...(credited > 0 ? [{ label: 'Avoirs', value: -credited }] : []),
              ...(inv.amount_paid > 0 || credited > 0
                ? [{ label: 'Net à payer', value: balance, strong: true }]
                : []),
            ]}
            notes={
              <>
                <p>
                  Paiement par espèces, virement, chèque ou Mobile Money (T-Money / Flooz). Merci de
                  rappeler le numéro {inv.number} lors du règlement.
                </p>
                {inv.notes && <p className="mt-2">{inv.notes}</p>}
              </>
            }
          />
        </PrintSheet>
      )}
    </div>
  );
}

function CreditNoteDialog({
  invoice,
  max,
  onClose,
  onConfirm,
}: {
  invoice: Invoice;
  max: number;
  onClose: () => void;
  onConfirm: (amount: number, reason: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(max);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Avoir sur {invoice.number}</DialogTitle>
          <DialogDescription>
            L'avoir réduit le reste dû. Maximum : {formatMoney(max)} TTC.
          </DialogDescription>
        </DialogHeader>
        <FormField label="Montant TTC" required>
          <NumberInput value={amount} onValueChange={setAmount} unit="FCFA" />
        </FormField>
        <FormField label="Motif" required>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Geste commercial, erreur de métré, casse…"
          />
        </FormField>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            size="lg"
            loading={saving}
            disabled={amount <= 0 || amount > max || reason.trim().length < 3}
            onClick={async () => {
              setSaving(true);
              await onConfirm(amount, reason.trim());
              setSaving(false);
            }}
          >
            Émettre l'avoir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
