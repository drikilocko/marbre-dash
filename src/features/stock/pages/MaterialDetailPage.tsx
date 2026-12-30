import { createColumnHelper } from '@tanstack/react-table';
import { ArrowLeft, Gem, Layers, Pencil, Plus, Scissors } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can } from '@/auth';
import { DataTable, EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useEntity, useList } from '@/data/hooks';
import { FINISH_LABELS, MATERIAL_FAMILY_LABELS, type EntityOf } from '@/domain';
import { formatDimensions, formatM2, formatMoney } from '@/lib/format';
import { InfoRow } from '../components/fields';
import { MaterialFormDialog } from '../components/MaterialFormDialog';
import { SlabWizardDialog } from '../components/SlabWizardDialog';
import { MaterialSwatch, SlabStatusBadge, useStockLookups } from '../components/StockBits';

type Slab = EntityOf<'slabs'>;
const col = createColumnHelper<Slab>();

export default function MaterialDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const material = useEntity('materials', id);
  const slabs = useList('slabs', { where: { material_id: id ?? '' }, orderBy: { field: 'code' } });
  const offcuts = useList('offcuts', { where: { material_id: id ?? '', status: 'disponible' } });
  const lookups = useStockLookups();
  const [edit, setEdit] = useState(false);
  const [newSlab, setNewSlab] = useState(false);

  const stats = useMemo(() => {
    const rows = slabs.data ?? [];
    const sum = (st: Slab['status'][]) =>
      rows.filter((s) => st.includes(s.status)).reduce((a, s) => a + s.area_m2, 0);
    return {
      available: sum(['disponible']),
      reserved: sum(['reservee', 'en_decoupe']),
      count: rows.filter((s) => s.status === 'disponible').length,
      offcuts: (offcuts.data ?? []).reduce((a, o) => a + o.area_m2, 0),
    };
  }, [slabs.data, offcuts.data]);

  const columns = useMemo(
    () => [
      col.accessor('code', {
        header: 'Code',
        cell: (c) => <span className="font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((s) => formatDimensions(s.length_mm, s.width_mm, s.thickness_mm), {
        id: 'dims',
        header: 'Dimensions',
        meta: { mobile: 'secondary' },
      }),
      col.accessor('area_m2', {
        header: 'Surface',
        cell: (c) => formatM2(c.getValue()),
        meta: { align: 'right' },
      }),
      col.accessor((s) => lookups.locationCode(s.location_id), {
        id: 'location',
        header: 'Emplacement',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <SlabStatusBadge status={c.getValue()} />,
        meta: { mobile: 'trailing' },
      }),
    ],
    [lookups],
  );

  if (material.isPending) return <LoadingState rows={6} />;
  if (material.isError)
    return <ErrorState error={material.error} onRetry={() => void material.refetch()} />;
  const m = material.data;
  if (!m)
    return (
      <EmptyState
        icon={Gem}
        title="Matière introuvable"
        action={
          <Button variant="outline" asChild>
            <Link to="/stock/matieres">Retour au catalogue</Link>
          </Button>
        }
      />
    );

  return (
    <div>
      <PageHeader
        title={m.name}
        description={`${m.code} · ${MATERIAL_FAMILY_LABELS[m.family]} · ${m.origin}`}
        icon={Gem}
        primaryAction={{
          label: 'Nouvelle tranche',
          icon: Plus,
          permission: 'stock.create',
          onClick: () => setNewSlab(true),
        }}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/stock/matieres')}>
              <ArrowLeft /> Catalogue
            </Button>
            <Can I="stock.update">
              <Button variant="outline" onClick={() => setEdit(true)}>
                <Pencil /> Modifier
              </Button>
            </Can>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="overflow-hidden">
          <div className="h-48">
            <MaterialSwatch material={m} />
          </div>
          <CardContent className="pt-4">
            <InfoRow label="Prix de vente">{formatMoney(m.sale_price_m2)}/m²</InfoRow>
            <Can I="costs.view">
              <InfoRow label="Prix d'achat">{formatMoney(m.purchase_price_m2)}/m²</InfoRow>
              <InfoRow label="CMUP">{formatMoney(m.cmup_m2)}/m²</InfoRow>
            </Can>
            <InfoRow label="Épaisseurs">
              {m.thicknesses_mm.map((t) => `${t / 10} cm`).join(' · ')}
            </InfoRow>
            <InfoRow label="Finitions">
              <span className="flex flex-wrap justify-end gap-1">
                {m.finishes.map((f) => (
                  <Badge key={f}>{FINISH_LABELS[f]}</Badge>
                ))}
              </span>
            </InfoRow>
            <InfoRow label="Aspect">{m.color ?? '—'}</InfoRow>
            <InfoRow label="Stock minimum">{formatM2(m.min_stock_m2, 0)}</InfoRow>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Disponible"
              value={formatM2(stats.available, 1)}
              icon={Layers}
              hint={`${stats.count} tranche(s)`}
              loading={slabs.isPending}
            />
            <StatCard
              label="Réservé / en découpe"
              value={formatM2(stats.reserved, 1)}
              loading={slabs.isPending}
            />
            <StatCard
              label="Chutes disponibles"
              value={formatM2(stats.offcuts, 2)}
              icon={Scissors}
              onClick={() => navigate(`/stock/chutes?matiere=${m.id}`)}
              loading={offcuts.isPending}
            />
            <Can I="costs.view">
              <StatCard
                label="Valeur (CMUP)"
                value={formatMoney(Math.round((stats.available + stats.reserved) * m.cmup_m2), {
                  compact: true,
                })}
                loading={slabs.isPending}
              />
            </Can>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Tranches de cette matière</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={slabs.data}
                columns={columns}
                loading={slabs.isPending}
                error={slabs.error}
                onRetry={() => void slabs.refetch()}
                onRowClick={(s) => navigate(`/stock/tranches/${s.id}`)}
                pageSize={10}
                emptyState={
                  <EmptyState
                    icon={Layers}
                    title="Aucune tranche"
                    description="Enregistrez une tranche ou réceptionnez un bon de commande."
                  />
                }
              />
            </CardContent>
          </Card>
        </div>
      </div>
      <MaterialFormDialog open={edit} onOpenChange={setEdit} material={m} />
      <SlabWizardDialog open={newSlab} onOpenChange={setNewSlab} materialId={m.id} />
    </div>
  );
}
