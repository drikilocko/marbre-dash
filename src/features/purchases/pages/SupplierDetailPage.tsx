import { createColumnHelper } from '@tanstack/react-table';
import { ArrowLeft, Pencil, Plus, ShoppingBag, TrendingUp, Truck, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermission } from '@/auth';
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  notify,
  PageHeader,
  StatCard,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEntity, useList, useUpdate } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { priceHistory, type PricePoint } from '../api/purchaseLogic';
import { InfoRow } from '../components/fields';
import { PoStatusBadge, Rating } from '../components/PurchaseBits';
import { SupplierFormDialog } from '../components/SupplierFormDialog';

type PurchaseOrder = EntityOf<'purchase_orders'>;
const pcol = createColumnHelper<PricePoint>();
const ocol = createColumnHelper<PurchaseOrder>();

export default function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supplier = useEntity('suppliers', id);
  const orders = useList('purchase_orders', {
    where: { supplier_id: id ?? '' },
    orderBy: { field: 'order_date', direction: 'desc' },
  });
  const orderIds = useMemo(() => (orders.data ?? []).map((o) => o.id), [orders.data]);
  const lines = useList(
    'po_lines',
    { where: { purchase_order_id: orderIds } },
    { enabled: orderIds.length > 0 },
  );
  const invoices = useList('supplier_invoices', { where: { supplier_id: id ?? '' } });
  const update = useUpdate('suppliers');
  const canEdit = usePermission('suppliers.update');
  const canSeeCosts = usePermission('costs.view');
  const [edit, setEdit] = useState(false);

  const history = useMemo(() => priceHistory(orders.data ?? [], lines.data ?? []), [orders.data, lines.data]);
  const stats = useMemo(() => {
    const valid = (orders.data ?? []).filter((o) => o.status !== 'annule' && o.status !== 'brouillon');
    const due = (invoices.data ?? []).reduce((a, i) => a + (i.total - i.amount_paid), 0);
    return { count: valid.length, amount: valid.reduce((a, o) => a + o.total, 0), due };
  }, [orders.data, invoices.data]);

  const priceColumns = useMemo(
    () => [
      pcol.accessor('date', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      pcol.accessor('description', { header: 'Article', meta: { mobile: 'primary' } }),
      pcol.accessor('po_number', { header: 'Bon', meta: { mobile: 'hidden' } }),
      pcol.accessor('unit_price', {
        header: 'Prix unitaire',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'trailing' },
      }),
      pcol.accessor('change', {
        header: 'Variation',
        cell: (c) => {
          const v = c.getValue();
          if (v === null) return <span className="text-muted-foreground">—</span>;
          return (
            <span className={cn('num', v > 0 ? 'text-danger' : v < 0 ? 'text-success' : 'text-muted-foreground')}>
              {formatPercent(v, 1, true)}
            </span>
          );
        },
        meta: { align: 'right', mobile: 'hidden' },
      }),
    ],
    [],
  );
  const orderColumns = useMemo(
    () => [
      ocol.accessor('number', { header: 'Numéro', cell: (c) => <span className="font-medium">{c.getValue()}</span>, meta: { mobile: 'primary' } }),
      ocol.accessor('order_date', { header: 'Date', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'secondary' } }),
      ocol.accessor('total', { header: 'Total', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } }),
      ocol.accessor('status', { header: 'Statut', cell: (c) => <PoStatusBadge status={c.getValue()} />, meta: { mobile: 'trailing' } }),
    ],
    [],
  );

  if (supplier.isPending) return <LoadingState rows={6} />;
  if (supplier.isError) return <ErrorState error={supplier.error} onRetry={() => void supplier.refetch()} />;
  const s = supplier.data;
  if (!s)
    return (
      <EmptyState
        icon={Truck}
        title="Fournisseur introuvable"
        action={
          <Button variant="outline" asChild>
            <Link to="/achats/fournisseurs">Retour</Link>
          </Button>
        }
      />
    );

  const rate = async (rating: number) => {
    try {
      await update.mutateAsync({ id: s.id, patch: { rating } });
      notify.success('Évaluation enregistrée');
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <div>
      <PageHeader
        title={s.name}
        description={`${s.code} · ${[s.city, s.country].filter(Boolean).join(', ')}`}
        icon={Truck}
        primaryAction={{
          label: 'Nouveau bon de commande',
          icon: Plus,
          permission: 'purchases.create',
          onClick: () => navigate(`/achats/commandes/nouveau?fournisseur=${s.id}`),
        }}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/achats/fournisseurs')}>
              <ArrowLeft /> Fournisseurs
            </Button>
            <Can I="suppliers.update">
              <Button variant="outline" onClick={() => setEdit(true)}>
                <Pencil /> Modifier
              </Button>
            </Can>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardContent className="pt-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Évaluation</span>
              <Rating value={s.rating} onChange={canEdit ? (v) => void rate(v) : undefined} />
            </div>
            <InfoRow label="Contact">{s.contact_name ?? '—'}</InfoRow>
            <InfoRow label="Téléphone">{s.phone ? <a href={`tel:${s.phone}`} className="text-primary-ink">{s.phone}</a> : '—'}</InfoRow>
            <InfoRow label="E-mail">{s.email ? <a href={`mailto:${s.email}`} className="text-primary-ink">{s.email}</a> : '—'}</InfoRow>
            <InfoRow label="NIF">{s.nif ?? '—'}</InfoRow>
            <InfoRow label="Délai de livraison">{s.lead_time_days} jours</InfoRow>
            <InfoRow label="Paiement">{s.payment_terms_days} jours</InfoRow>
            <InfoRow label="Familles">{s.categories.join(', ') || '—'}</InfoRow>
            {s.notes && <p className="mt-3 text-sm text-muted-foreground">{s.notes}</p>}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Commandes" value={formatNumber(stats.count)} icon={ShoppingBag} loading={orders.isPending} />
            <StatCard label="Montant acheté" value={formatMoney(stats.amount, { compact: true })} icon={TrendingUp} loading={orders.isPending} />
            <StatCard label="Reste à payer" value={formatMoney(stats.due, { compact: true })} icon={Wallet} higherIsBetter={false} loading={invoices.isPending} />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Suivi</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue={canSeeCosts ? 'prix' : 'commandes'}>
                <TabsList>
                  {canSeeCosts && <TabsTrigger value="prix">Historique des prix</TabsTrigger>}
                  <TabsTrigger value="commandes">Bons de commande</TabsTrigger>
                </TabsList>
                {canSeeCosts && (<TabsContent value="prix">
                  <DataTable
                    data={history}
                    columns={priceColumns}
                    loading={orders.isPending || (orderIds.length > 0 && lines.isPending)}
                    error={lines.error}
                    pageSize={10}
                    exportFileName={`prix-${s.code}`}
                    emptyState={<EmptyState icon={TrendingUp} title="Aucun achat chez ce fournisseur" />}
                  />
                </TabsContent>)}
                <TabsContent value="commandes">
                  <DataTable
                    data={orders.data}
                    columns={orderColumns}
                    loading={orders.isPending}
                    error={orders.error}
                    onRowClick={(o) => navigate(`/achats/commandes/${o.id}`)}
                    pageSize={10}
                    emptyState={<EmptyState icon={ShoppingBag} title="Aucun bon de commande" />}
                  />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>
      <SupplierFormDialog open={edit} onOpenChange={setEdit} supplier={s} />
    </div>
  );
}
