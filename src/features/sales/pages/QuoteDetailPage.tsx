import {
  ArrowRightLeft,
  ChevronDown,
  Copy,
  FileText,
  GitBranch,
  MoreHorizontal,
  Printer,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermission } from '@/auth';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  notify,
  useConfirm,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useEntity, useList, useRemove, useRestore } from '@/data';
import { UNIT_LABELS, type Quote } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { DEFAULT_RATES, totalsFromQuote } from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { BusinessDocument } from '../components/BusinessDocument';
import { NumberInput } from '../components/NumberInput';
import { PrintSheet } from '../components/PrintSheet';
import { QuoteStatusBadge } from '../components/StatusBadge';
import { TotalsPanel } from '../components/TotalsPanel';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { addDaysIso } from '../lib/dates';
import { quoteLabel } from '../lib/labels';

export default function QuoteDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const canOrder = usePermission('orders.create');
  const canUpdate = usePermission('quotes.update');
  const canCreate = usePermission('quotes.create');
  const canDelete = usePermission('quotes.delete');

  const quote = useEntity('quotes', id);
  const lines = useList('quote_lines', { where: { quote_id: id }, orderBy: { field: 'position' } });
  const client = useEntity('clients', quote.data?.client_id);
  const versions = useList(
    'quotes',
    { where: { number: quote.data?.number ?? '' }, orderBy: { field: 'version' } },
    { enabled: Boolean(quote.data) },
  );
  const orders = useList('orders', { where: { quote_id: id } }, { enabled: Boolean(id) });
  const remove = useRemove('quotes');
  const restore = useRestore('quotes');

  const [printing, setPrinting] = useState(false);
  const [converting, setConverting] = useState(false);
  const [busy, setBusy] = useState(false);

  if (quote.isPending) return <LoadingState rows={6} />;
  if (quote.isError) return <ErrorState error={quote.error} onRetry={() => void quote.refetch()} />;
  if (!quote.data)
    return (
      <EmptyState
        icon={FileText}
        title="Devis introuvable"
        description="Il a peut-être été supprimé."
        action={
          <Button asChild variant="outline">
            <Link to="/devis">Retour aux devis</Link>
          </Button>
        }
      />
    );

  const q = quote.data;
  const order = orders.data?.[0];
  const shown = totalsFromQuote(q);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      notify.success(ok);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (s: Quote['status'], label: string) =>
    run(() => service.setQuoteStatus(q, s), label);

  const onDelete = async () => {
    if (
      !(await confirm({
        title: `Supprimer le devis ${quoteLabel(q)} ?`,
        description: 'Le devis passe à la corbeille ; vous pourrez annuler juste après.',
        destructive: true,
        confirmLabel: 'Supprimer',
      }))
    )
      return;
    try {
      await remove.mutateAsync(q.id);
      notify.undoable(`Devis ${quoteLabel(q)} supprimé`, () => void restore.mutateAsync(q.id));
      navigate('/devis');
    } catch (e) {
      notify.error(e);
    }
  };

  const primary = order
    ? {
        label: 'Voir la commande',
        icon: ArrowRightLeft,
        onClick: () => navigate(`/commandes/${order.id}`),
      }
    : canOrder && q.status !== 'refuse' && q.status !== 'expire'
      ? {
          label: 'Convertir en commande',
          icon: ArrowRightLeft,
          permission: 'orders.create',
          onClick: () => setConverting(true),
        }
      : { label: 'Aperçu PDF', icon: Printer, onClick: () => setPrinting(true) };

  return (
    <div>
      <PageHeader
        title={`Devis ${quoteLabel(q)}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <QuoteStatusBadge status={q.status} />
            {client.data && (
              <Link to={`/clients/${client.data.id}`} className="text-primary-ink hover:underline">
                {client.data.name}
              </Link>
            )}
            <span>
              · émis le {formatDate(q.issue_date)} · valable jusqu'au {formatDate(q.valid_until)}
            </span>
          </span>
        }
        icon={FileText}
        primaryAction={primary}
        actions={
          <>
            {primary.label !== 'Aperçu PDF' && (
              <Button variant="outline" onClick={() => setPrinting(true)}>
                <Printer /> Aperçu PDF
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={busy} aria-label="Autres actions">
                  <MoreHorizontal /> Actions <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canUpdate && q.status === 'brouillon' && (
                  <DropdownMenuItem
                    onSelect={() => void setStatus('envoye', 'Devis marqué envoyé')}
                  >
                    <Send /> Marquer envoyé
                  </DropdownMenuItem>
                )}
                {canUpdate && (q.status === 'envoye' || q.status === 'brouillon') && (
                  <>
                    <DropdownMenuItem onSelect={() => void setStatus('accepte', 'Devis accepté')}>
                      <ThumbsUp /> Accepté par le client
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void setStatus('refuse', 'Devis refusé')}>
                      <ThumbsDown /> Refusé par le client
                    </DropdownMenuItem>
                  </>
                )}
                {canCreate && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => navigate(`/devis/nouveau?from=${q.id}&mode=version`)}
                    >
                      <GitBranch /> Nouvelle version (V{q.version + 1})
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => navigate(`/devis/nouveau?from=${q.id}&mode=duplicate`)}
                    >
                      <Copy /> Dupliquer
                    </DropdownMenuItem>
                  </>
                )}
                {canDelete && !order && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => void onDelete()}>
                      <Trash2 /> Supprimer
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader>
            <CardTitle>Lignes du devis</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {lines.isPending ? (
              <LoadingState rows={4} />
            ) : lines.isError ? (
              <ErrorState error={lines.error} onRetry={() => void lines.refetch()} />
            ) : (lines.data ?? []).length === 0 ? (
              <EmptyState
                title="Aucune ligne"
                description="Créez une nouvelle version pour chiffrer."
              />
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
                        <Can I="costs.view"> · coût {formatMoney(l.unit_cost)}</Can>
                      </p>
                    </div>
                    <span className="num shrink-0 font-medium">{formatMoney(l.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <TotalsPanel totals={shown} compact vatLabel={`TVA ${formatNumber(q.tax_rate, 0)} %`} />
          </Card>
          {(versions.data ?? []).length > 1 && (
            <Card className="p-4">
              <p className="mb-2 font-display font-semibold">Versions</p>
              <ul className="flex flex-col gap-1">
                {(versions.data ?? []).map((v) => (
                  <li key={v.id}>
                    <Link
                      to={`/devis/${v.id}`}
                      className="flex min-h-11 items-center justify-between gap-2 rounded-control px-2 text-sm hover:bg-accent"
                      aria-current={v.id === q.id ? 'page' : undefined}
                    >
                      <span className="num">V{v.version}</span>
                      <span className="num text-muted-foreground">{formatMoney(v.total)}</span>
                      <QuoteStatusBadge status={v.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {q.site_address && (
            <Card className="p-4 text-sm">
              <p className="text-muted-foreground">Chantier</p>
              <p>{q.site_address}</p>
            </Card>
          )}
          {order && (
            <Card className="p-4 text-sm">
              <p className="text-muted-foreground">Commande</p>
              <Link to={`/commandes/${order.id}`} className="num text-primary-ink hover:underline">
                {order.number}
              </Link>{' '}
              <Badge tone="success">Convertie</Badge>
            </Card>
          )}
        </div>
      </div>

      {converting && (
        <ConvertDialog
          quote={q}
          onClose={() => setConverting(false)}
          onConfirm={async (depositRate, expectedDate) => {
            try {
              const o = await service.convertToOrder(q, {
                depositRate,
                expectedDate,
                orderDate: todayIso(),
              });
              notify.success(
                `Commande ${o.number} créée`,
                `Acompte demandé : ${formatMoney(o.deposit_amount)}`,
              );
              navigate(`/commandes/${o.id}`);
            } catch (e) {
              notify.error(e, 'Conversion impossible');
            }
          }}
        />
      )}

      {printing && (
        <PrintSheet title={`Devis ${quoteLabel(q)}`} onClose={() => setPrinting(false)}>
          <BusinessDocument
            company={settings.company}
            heading="DEVIS"
            number={quoteLabel(q)}
            meta={[
              { label: 'Date', value: formatDate(q.issue_date) },
              { label: 'Valable jusqu’au', value: formatDate(q.valid_until) },
            ]}
            client={client.data ?? null}
            siteAddress={q.site_address}
            lines={lines.data ?? []}
            totals={[
              { label: 'Total HT', value: q.subtotal },
              ...(q.discount > 0
                ? [
                    { label: 'Remise', value: -q.discount },
                    { label: 'Net HT', value: q.subtotal - q.discount },
                  ]
                : []),
              { label: `TVA ${formatNumber(q.tax_rate, 0)} %`, value: q.tax_amount },
              { label: 'Total TTC', value: q.total, strong: true },
            ]}
            notes={
              <>
                {q.notes && <p className="mb-2 text-foreground">{q.notes}</p>}
                <p>
                  Acompte de {DEFAULT_RATES.depositRate} % à la commande, solde à la pose.
                  Dimensions à confirmer après prise de mesures sur site. Bon pour accord, date et
                  signature :
                </p>
                <div className="mt-3 h-16 rounded-control border border-dashed border-border" />
              </>
            }
          />
        </PrintSheet>
      )}
    </div>
  );
}

function ConvertDialog({
  quote,
  onClose,
  onConfirm,
}: {
  quote: Quote;
  onClose: () => void;
  onConfirm: (depositRate: number, expectedDate: string | null) => Promise<void>;
}) {
  const [rate, setRate] = useState<number>(DEFAULT_RATES.depositRate);
  const [expected, setExpected] = useState(addDaysIso(todayIso(), 21));
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convertir en commande</DialogTitle>
          <DialogDescription>
            Le devis {quoteLabel(quote)} ({formatMoney(quote.total)}) devient une commande
            confirmée.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label="Acompte demandé"
            hint={formatMoney(Math.round((quote.total * rate) / 100))}
          >
            <NumberInput value={rate} onValueChange={(v) => setRate(Math.min(100, v))} unit="%" />
          </FormField>
          <FormField label="Date de pose prévue">
            <Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            size="lg"
            loading={saving}
            onClick={async () => {
              setSaving(true);
              await onConfirm(rate, expected || null);
              setSaving(false);
            }}
          >
            <ArrowRightLeft /> Créer la commande
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
