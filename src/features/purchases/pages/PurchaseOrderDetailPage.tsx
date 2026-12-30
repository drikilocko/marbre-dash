import {
  ArrowLeft,
  Ban,
  FileText,
  PackageCheck,
  Send,
  ShoppingBag,
  Ship,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermission } from '@/auth';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  notify,
  PageHeader,
  useConfirm,
  type PrimaryAction,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useEntity, useList } from '@/data/hooks';
import { UNIT_LABELS, type EntityOf } from '@/domain';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { landedCostTable, lineComplete } from '../api/purchaseLogic';
import { usePurchaseActions } from '../api/usePurchaseActions';
import { Chips, InfoRow, NumberField } from '../components/fields';
import { InvoiceDialog, PayDialog } from '../components/InvoiceDialogs';
import {
  CUSTOMS_LABELS,
  InvoiceStatusBadge,
  PoStatusBadge,
  usePurchaseLookups,
} from '../components/PurchaseBits';
import { ReceptionDialog } from '../components/ReceptionDialog';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type Customs = PurchaseOrder['customs_status'];

export default function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const po = useEntity('purchase_orders', id);
  const lines = useList('po_lines', { where: { purchase_order_id: id ?? '' } });
  const receptions = useList('receptions', {
    where: { purchase_order_id: id ?? '' },
    orderBy: { field: 'received_at', direction: 'desc' },
  });
  const invoices = useList('supplier_invoices', { where: { purchase_order_id: id ?? '' } });
  const lookups = usePurchaseLookups();
  const { run } = usePurchaseActions();
  const confirm = useConfirm();
  const canUpdate = usePermission('purchases.update');
  const [dialog, setDialog] = useState<'reception' | 'invoice' | null>(null);
  const [paying, setPaying] = useState<EntityOf<'supplier_invoices'> | null>(null);
  const [fees, setFees] = useState<{ freight_cost: number; customs_cost: number; other_costs: number } | null>(null);

  const landed = useMemo(
    () => (po.data && lines.data ? landedCostTable(po.data, lines.data) : []),
    [po.data, lines.data],
  );

  if (po.isPending) return <LoadingState rows={6} />;
  if (po.isError) return <ErrorState error={po.error} onRetry={() => void po.refetch()} />;
  const p = po.data;
  if (!p)
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Bon de commande introuvable"
        action={
          <Button variant="outline" asChild>
            <Link to="/achats/commandes">Retour</Link>
          </Button>
        }
      />
    );

  const invoice = (invoices.data ?? [])[0];
  const allLines = lines.data ?? [];
  const progress = allLines.length
    ? (allLines.reduce((a, l) => a + Math.min(1, l.received_quantity / (l.quantity || 1)), 0) / allLines.length) * 100
    : 0;
  const imported = p.customs_status !== 'non_applicable';

  const act = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      notify.success(label);
    } catch (e) {
      notify.error(e);
    }
  };

  let primary: PrimaryAction | undefined;
  if (p.status === 'brouillon')
    primary = {
      label: 'Envoyer au fournisseur',
      icon: Send,
      permission: 'purchases.update',
      onClick: () => void act('Bon envoyé', () => run((a) => a.setStatus(p, 'envoye'))),
    };
  else if (p.status === 'envoye' || p.status === 'partiellement_recu')
    primary = {
      label: 'Réceptionner',
      icon: PackageCheck,
      permission: 'purchases.update',
      onClick: () => setDialog('reception'),
    };
  else if (p.status === 'recu' && !invoice && !invoices.isPending)
    primary = {
      label: 'Saisir la facture',
      icon: FileText,
      permission: 'purchases.create',
      onClick: () => setDialog('invoice'),
    };
  else if (invoice && invoice.status !== 'payee')
    primary = {
      label: 'Payer la facture',
      icon: Wallet,
      permission: 'purchases.update',
      onClick: () => setPaying(invoice),
    };

  const steps = [
    { label: 'Commandé', done: p.status !== 'brouillon' },
    { label: 'Reçu', done: p.status === 'recu' },
    { label: 'Facturé', done: Boolean(invoice) },
    { label: 'Payé', done: invoice?.status === 'payee' },
  ];

  return (
    <div>
      <PageHeader
        title={`Bon ${p.number}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Link to={`/achats/fournisseurs/${p.supplier_id}`} className="hover:text-primary-ink">
              {lookups.supplierName(p.supplier_id)}
            </Link>
            · {formatDate(p.order_date)} <PoStatusBadge status={p.status} />
          </span>
        }
        icon={ShoppingBag}
        primaryAction={primary}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/achats/commandes')}>
              <ArrowLeft /> Bons de commande
            </Button>
            {canUpdate && (p.status === 'brouillon' || p.status === 'envoye') && (
              <Button
                variant="outline"
                onClick={async () => {
                  if (await confirm({ title: `Annuler le bon ${p.number} ?`, destructive: true }))
                    void act('Bon annulé', () => run((a) => a.setStatus(p, 'annule')));
                }}
              >
                <Ban /> Annuler le bon
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-4 p-4">
        <ol className="grid grid-cols-4 gap-2" aria-label="Avancement">
          {steps.map((s, i) => (
            <li key={s.label} className="flex flex-col items-center gap-1 text-center text-xs">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold ${
                  s.done ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'
                }`}
              >
                {i + 1}
              </span>
              <span className={s.done ? 'text-foreground' : 'text-muted-foreground'}>{s.label}</span>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Articles commandés</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {lines.isPending && <LoadingState rows={3} />}
              {allLines.map((l) => {
                const pct = Math.min(100, (l.received_quantity / (l.quantity || 1)) * 100);
                const row = landed.find((x) => x.line.id === l.id);
                return (
                  <div key={l.id} className="rounded-control border border-border/70 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium">{l.description}</p>
                      <p className="num text-sm">{formatMoney(l.total)}</p>
                    </div>
                    <p className="num text-xs text-muted-foreground">
                      {formatNumber(l.quantity, 2)} {UNIT_LABELS[l.unit]} × {formatMoney(l.unit_price)}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      <Progress value={pct} tone={lineComplete(l) ? 'success' : 'gold'} className="flex-1" />
                      <span className="num w-32 text-right text-xs text-muted-foreground">
                        reçu {formatNumber(l.received_quantity, 2)} {UNIT_LABELS[l.unit]}
                      </span>
                    </div>
                    {imported && row && (
                      <Can I="costs.view">
                        <p className="num mt-2 text-xs text-muted-foreground">
                          Frais répartis {formatMoney(row.allocated)} · coût de revient{' '}
                          <span className="text-primary-ink">
                            {formatMoney(row.landed_unit_cost)}/{UNIT_LABELS[l.unit]}
                          </span>{' '}
                          (×{formatNumber(row.coefficient, 3)})
                        </p>
                      </Can>
                    )}
                  </div>
                );
              })}
              <div className="mt-1 flex items-center gap-3">
                <Progress value={progress} className="flex-1" />
                <span className="num text-xs text-muted-foreground">{formatPercent(progress, 0)} reçu</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Réceptions</CardTitle>
            </CardHeader>
            <CardContent>
              {(receptions.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune réception pour l'instant.</p>
              ) : (
                (receptions.data ?? []).map((r) => (
                  <InfoRow key={r.id} label={formatDate(r.received_at, 'medium')}>
                    {r.is_partial ? 'Partielle' : 'Totale'} · {r.lines.length} ligne(s)
                  </InfoRow>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="pt-5">
              <InfoRow label="Articles">{formatMoney(p.subtotal)}</InfoRow>
              <InfoRow label="Transport">{formatMoney(p.freight_cost)}</InfoRow>
              <InfoRow label="Douane">{formatMoney(p.customs_cost)}</InfoRow>
              <InfoRow label="Autres frais">{formatMoney(p.other_costs)}</InfoRow>
              <div className="num mt-2 flex justify-between font-display text-lg font-semibold text-primary-ink">
                <span>Total</span>
                <span>{formatMoney(p.total)}</span>
              </div>
              <InfoRow label="Livraison attendue">{formatDate(p.expected_date)}</InfoRow>
              {canUpdate && p.status !== 'recu' && p.status !== 'annule' && (
                <Button variant="link" className="mt-1 px-0" onClick={() => setFees({ freight_cost: p.freight_cost, customs_cost: p.customs_cost, other_costs: p.other_costs })}>
                  Modifier les frais d'approche
                </Button>
              )}
              {fees && (
                <div className="mt-3 flex flex-col gap-2">
                  <NumberField label="Transport" unit="FCFA" value={fees.freight_cost} onChange={(v) => setFees({ ...fees, freight_cost: v ?? 0 })} />
                  <NumberField label="Douane" unit="FCFA" value={fees.customs_cost} onChange={(v) => setFees({ ...fees, customs_cost: v ?? 0 })} />
                  <NumberField label="Autres" unit="FCFA" value={fees.other_costs} onChange={(v) => setFees({ ...fees, other_costs: v ?? 0 })} />
                  <Button
                    variant="secondary"
                    onClick={() =>
                      void act('Frais mis à jour', () => run((a) => a.updateFees(p, fees))).then(() => setFees(null))
                    }
                  >
                    Enregistrer les frais
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
          {imported && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Ship className="h-4 w-4 text-primary-ink" /> Importation
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <InfoRow label="Container">{p.container_number ?? '—'}</InfoRow>
                {canUpdate ? (
                  <Chips<Customs>
                    ariaLabel="Dédouanement"
                    value={p.customs_status}
                    onChange={(v) => void act('Statut douanier mis à jour', () => run((a) => a.setCustoms(p, v)))}
                    options={(['en_transit', 'au_port', 'dedouane'] as const).map((c) => ({ value: c, label: CUSTOMS_LABELS[c] }))}
                    className="flex-wrap"
                  />
                ) : (
                  <InfoRow label="Statut">{CUSTOMS_LABELS[p.customs_status]}</InfoRow>
                )}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Facture fournisseur</CardTitle>
            </CardHeader>
            <CardContent>
              {invoice ? (
                <>
                  <InfoRow label="Numéro">{invoice.number}</InfoRow>
                  <InfoRow label="Échéance">{formatDate(invoice.due_date)}</InfoRow>
                  <InfoRow label="Payé">
                    {formatMoney(invoice.amount_paid)} / {formatMoney(invoice.total)}
                  </InfoRow>
                  <InfoRow label="Statut">
                    <InvoiceStatusBadge status={invoice.status} />
                  </InfoRow>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {p.status === 'recu' ? 'À saisir à réception de la facture.' : 'Après la réception.'}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ReceptionDialog po={p} lines={allLines} open={dialog === 'reception'} onOpenChange={(o) => !o && setDialog(null)} />
      <InvoiceDialog po={p} open={dialog === 'invoice'} onOpenChange={(o) => !o && setDialog(null)} />
      <PayDialog invoice={paying} onOpenChange={(o) => !o && setPaying(null)} />
    </div>
  );
}
