import { ClipboardList, Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermission } from '@/auth';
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
import { useEntity, useList, useUpdate } from '@/data';
import { ORDER_STATUSES, type Order } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, formatPercent, todayIso } from '@/lib/format';
import { DEFAULT_RATES } from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { NumberInput } from '../components/NumberInput';
import { SelectField } from '../components/SelectField';
import { InvoiceStatusBadge, OrderStatusBadge } from '../components/StatusBadge';
import { useSalesSettings } from '../hooks/useSalesSettings';
import {
  INVOICE_TYPE_LABELS,
  ORDER_STATUS_LABELS,
  effectiveInvoiceStatus,
  quoteLabel,
} from '../lib/labels';

export default function OrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const canInvoices = usePermission('invoices.view');
  const canUpdate = usePermission('orders.update');
  const order = useEntity('orders', id);
  const client = useEntity('clients', order.data?.client_id);
  const quote = useEntity('quotes', order.data?.quote_id);
  const invoices = useList(
    'invoices',
    { where: { order_id: id }, orderBy: { field: 'issue_date' } },
    { enabled: canInvoices },
  );
  const update = useUpdate('orders');
  const [invoicing, setInvoicing] = useState(false);
  const today = todayIso();

  if (order.isPending) return <LoadingState rows={6} />;
  if (order.isError) return <ErrorState error={order.error} onRetry={() => void order.refetch()} />;
  if (!order.data)
    return (
      <EmptyState
        icon={ClipboardList}
        title="Commande introuvable"
        action={
          <Button asChild variant="outline">
            <Link to="/commandes">Retour aux commandes</Link>
          </Button>
        }
      />
    );
  const o = order.data;
  const valid = (invoices.data ?? []).filter((i) => i.status !== 'annulee' && i.type !== 'avoir');
  const invoiced = valid.reduce((s, i) => s + i.total, 0);
  const paid = valid.reduce((s, i) => s + i.amount_paid, 0);
  const remaining = Math.max(0, o.total - invoiced);

  return (
    <div>
      <PageHeader
        title={`Commande ${o.number}`}
        icon={ClipboardList}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={o.status} />
            {client.data && (
              <Link to={`/clients/${client.data.id}`} className="text-primary-ink hover:underline">
                {client.data.name}
              </Link>
            )}
            <span>· du {formatDate(o.order_date)}</span>
            {quote.data && (
              <Link to={`/devis/${quote.data.id}`} className="num text-primary-ink hover:underline">
                · devis {quoteLabel(quote.data)}
              </Link>
            )}
          </span>
        }
        primaryAction={
          remaining > 0 && o.status !== 'annulee'
            ? {
                label: 'Facturer',
                icon: Receipt,
                permission: 'invoices.create',
                onClick: () => setInvoicing(true),
              }
            : undefined
        }
        actions={
          canUpdate ? (
            <div className="w-48">
              <SelectField
                label={<span className="sr-only">Statut de la commande</span>}
                value={o.status}
                onChange={async (v) => {
                  try {
                    await update.mutateAsync({ id: o.id, patch: { status: v as Order['status'] } });
                    notify.success(`Commande : ${ORDER_STATUS_LABELS[v as Order['status']]}`);
                  } catch (e) {
                    notify.error(e);
                  }
                }}
                options={ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))}
              />
            </div>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Montant TTC" value={formatMoney(o.total)} />
        <StatCard
          label="Acompte demandé"
          value={formatMoney(o.deposit_amount)}
          hint={o.total ? formatPercent((o.deposit_amount / o.total) * 100, 0) : undefined}
        />
        <Can I="invoices.view">
          <StatCard
            label="Facturé"
            value={formatMoney(invoiced)}
            hint={`reste ${formatMoney(remaining)}`}
          />
          <StatCard label="Encaissé" value={formatMoney(paid)} />
        </Can>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Can
          I="invoices.view"
          fallback={
            <Card className="p-5 text-sm text-muted-foreground">
              La facturation est gérée par la comptabilité.
            </Card>
          }
        >
          <Card>
            <CardHeader>
              <CardTitle>Factures</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {invoices.isPending ? (
                <LoadingState rows={3} />
              ) : invoices.isError ? (
                <ErrorState error={invoices.error} onRetry={() => void invoices.refetch()} />
              ) : (invoices.data ?? []).length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="Pas encore de facture"
                  description="Commencez par la facture d'acompte."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {(invoices.data ?? []).map((i) => (
                    <li key={i.id}>
                      <Link
                        to={`/factures/${i.id}`}
                        className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-accent"
                      >
                        <span className="min-w-0">
                          <span className="num block font-medium">{i.number}</span>
                          <span className="block text-xs text-muted-foreground">
                            {INVOICE_TYPE_LABELS[i.type]} · {formatDate(i.issue_date)}
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="num">{formatMoney(i.total)}</span>
                          <InvoiceStatusBadge status={effectiveInvoiceStatus(i, today)} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </Can>
        <Card className="h-fit p-4 text-sm">
          <p className="text-muted-foreground">Pose prévue</p>
          <p className="font-medium">{formatDate(o.expected_date, 'long')}</p>
          {o.notes && <p className="mt-3 text-muted-foreground">{o.notes}</p>}
          <Button variant="link" className="mt-3" onClick={() => navigate('/projets')}>
            Voir les projets et chantiers
          </Button>
        </Card>
      </div>

      {invoicing && (
        <InvoiceDialog
          order={o}
          hasInvoices={valid.length > 0}
          remaining={remaining}
          defaultDueDays={client.data?.payment_terms_days ?? 0}
          onClose={() => setInvoicing(false)}
          onCreated={(invId) => navigate(`/factures/${invId}`)}
        />
      )}
    </div>
  );
}

function InvoiceDialog({
  order,
  hasInvoices,
  remaining,
  defaultDueDays,
  onClose,
  onCreated,
}: {
  order: Order;
  hasInvoices: boolean;
  remaining: number;
  defaultDueDays: number;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const [type, setType] = useState<'acompte' | 'situation' | 'finale'>(
    hasInvoices ? 'finale' : 'acompte',
  );
  const depositPct = order.total
    ? Math.round((order.deposit_amount / order.total) * 100)
    : DEFAULT_RATES.depositRate;
  const [percent, setPercent] = useState(depositPct || DEFAULT_RATES.depositRate);
  const [dueDays, setDueDays] = useState(hasInvoices ? defaultDueDays || 15 : 0);
  const [saving, setSaving] = useState(false);
  const types = ['acompte', 'situation', 'finale'] as const;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Facturer la commande {order.number}</DialogTitle>
          <DialogDescription>Reste à facturer : {formatMoney(remaining)} TTC</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Type de facture" className="grid grid-cols-3 gap-2">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => {
                setType(t);
                setDueDays(t === 'acompte' ? 0 : defaultDueDays || 15);
              }}
              className={cn(
                'min-h-14 rounded-control border px-2 text-sm transition-colors',
                type === t
                  ? 'border-primary bg-primary/15 text-primary-ink'
                  : 'border-border text-muted-foreground hover:border-primary/40',
              )}
            >
              {t === 'acompte' ? 'Acompte' : t === 'situation' ? 'Situation' : 'Finale (solde)'}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {type !== 'finale' && (
            <FormField label="Pourcentage du montant HT">
              <NumberInput
                value={percent}
                onValueChange={(v) => setPercent(Math.min(100, v))}
                unit="%"
              />
            </FormField>
          )}
          <FormField label="Échéance" hint={dueDays === 0 ? 'Payable à réception' : undefined}>
            <NumberInput value={dueDays} onValueChange={setDueDays} unit="jours" />
          </FormField>
        </div>
        <p className="text-xs text-muted-foreground">
          Numéro attribué automatiquement (numérotation continue). Une facture émise ne se supprime
          pas : elle se corrige par un avoir.
        </p>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            size="lg"
            loading={saving}
            onClick={async () => {
              setSaving(true);
              try {
                const inv = await service.createInvoice(order, {
                  type,
                  percent,
                  issueDate: todayIso(),
                  dueDays,
                });
                notify.success(`Facture ${inv.number} émise`, formatMoney(inv.total));
                onCreated(inv.id);
              } catch (e) {
                notify.error(e, 'Facturation impossible');
              } finally {
                setSaving(false);
              }
            }}
          >
            <Receipt /> Émettre la facture
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
