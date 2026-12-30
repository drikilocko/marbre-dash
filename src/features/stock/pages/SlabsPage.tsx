import { createColumnHelper } from '@tanstack/react-table';
import { Boxes, Layers, MapPin, Plus, QrCode } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, PageHeader, QueryState, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import { SLAB_STATUSES, SLAB_STATUS_LABELS, type EntityOf } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatDimensions, formatM2, formatMoney, formatNumber } from '@/lib/format';
import { Chips, InfoRow, SelectField } from '../components/fields';
import { SlabWizardDialog } from '../components/SlabWizardDialog';
import {
  BLOCK_STATUS_LABELS,
  SlabStatusBadge,
  useStockLookups,
} from '../components/StockBits';

type Slab = EntityOf<'slabs'>;
type Block = EntityOf<'blocks'>;
type StatusFilter = Slab['status'] | 'stock' | 'all';

const col = createColumnHelper<Slab>();
const bcol = createColumnHelper<Block>();

const DOT: Record<Slab['status'], string> = {
  disponible: 'bg-success',
  reservee: 'bg-primary',
  en_decoupe: 'bg-info',
  vendue: 'bg-muted-foreground',
  rebut: 'bg-danger',
};

export default function SlabsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const slabs = useList('slabs', { orderBy: { field: 'code', direction: 'desc' } });
  const blocks = useList('blocks', { orderBy: { field: 'code' } });
  const lookups = useStockLookups();
  const [status, setStatus] = useState<StatusFilter>('stock');
  const [materialId, setMaterialId] = useState<string | null>(null);
  const [block, setBlock] = useState<Block | null>(null);
  const tab = params.get('vue') ?? 'liste';
  const wizardOpen = params.get('nouveau') === '1';
  const setWizard = (open: boolean) =>
    setParams(
      (p) => {
        if (open) p.set('nouveau', '1');
        else p.delete('nouveau');
        return p;
      },
      { replace: true },
    );

  const rows = useMemo(
    () =>
      (slabs.data ?? []).filter(
        (s) =>
          (status === 'all' ||
            (status === 'stock'
              ? s.status === 'disponible' || s.status === 'reservee' || s.status === 'en_decoupe'
              : s.status === status)) &&
          (!materialId || s.material_id === materialId),
      ),
    [slabs.data, status, materialId],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of slabs.data ?? []) c[s.status] = (c[s.status] ?? 0) + 1;
    return c;
  }, [slabs.data]);

  const totals = useMemo(() => {
    const all = slabs.data ?? [];
    const area = (st: Slab['status']) =>
      all.filter((s) => s.status === st).reduce((a, s) => a + s.area_m2, 0);
    return { available: area('disponible'), reserved: area('reservee'), cutting: area('en_decoupe') };
  }, [slabs.data]);

  const columns = useMemo(
    () => [
      col.accessor('code', {
        header: 'Code',
        cell: (c) => <span className="font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((s) => lookups.materialName(s.material_id), {
        id: 'material',
        header: 'Matière',
        meta: { mobile: 'secondary' },
      }),
      col.accessor((s) => formatDimensions(s.length_mm, s.width_mm, s.thickness_mm), {
        id: 'dims',
        header: 'L × l × ép.',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('area_m2', {
        header: 'Surface',
        cell: (c) => formatM2(c.getValue()),
        meta: { align: 'right', mobile: 'secondary' },
      }),
      col.accessor((s) => lookups.locationCode(s.location_id), {
        id: 'location',
        header: 'Emplacement',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <SlabStatusBadge status={c.getValue()} />,
        meta: { mobile: 'trailing', exportValue: (s) => SLAB_STATUS_LABELS[s.status] },
      }),
      col.accessor((s) => (s.reserved_project_id ? lookups.projectLabel(s.reserved_project_id) : ''), {
        id: 'project',
        header: 'Projet',
        meta: { mobile: 'hidden' },
      }),
      ...(can('costs.view')
        ? [
            col.accessor('unit_cost', {
              header: 'Coût',
              cell: (c) => formatMoney(c.getValue()),
              meta: { align: 'right', mobile: 'hidden' },
            }),
          ]
        : []),
    ],
    [lookups, can],
  );

  const blockColumns = useMemo(
    () => [
      bcol.accessor('code', {
        header: 'Bloc',
        cell: (c) => <span className="font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      bcol.accessor((b) => lookups.materialName(b.material_id), {
        id: 'material',
        header: 'Matière',
        meta: { mobile: 'secondary' },
      }),
      bcol.accessor((b) => formatDimensions(b.length_mm, b.width_mm, b.height_mm), {
        id: 'dims',
        header: 'Dimensions',
        meta: { mobile: 'hidden' },
      }),
      bcol.accessor(
        (b) => Math.round((b.length_mm * b.width_mm * b.height_mm) / 1e7) / 100,
        { id: 'volume', header: 'Volume (m³)', cell: (c) => formatNumber(c.getValue(), 2), meta: { align: 'right' } },
      ),
      bcol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={c.getValue() === 'en_stock' ? 'success' : c.getValue() === 'en_debitage' ? 'info' : 'neutral'}>
            {BLOCK_STATUS_LABELS[c.getValue()]}
          </Badge>
        ),
        meta: { mobile: 'trailing', exportValue: (b) => BLOCK_STATUS_LABELS[b.status] },
      }),
    ],
    [lookups],
  );

  const parc = useMemo(() => {
    const byLoc = new Map<string, Slab[]>();
    for (const s of slabs.data ?? []) {
      if (!s.location_id || s.status === 'vendue') continue;
      if (materialId && s.material_id !== materialId) continue;
      const arr = byLoc.get(s.location_id) ?? [];
      arr.push(s);
      byLoc.set(s.location_id, arr);
    }
    return lookups.locations
      .filter((l) => l.type === 'chevalet' || (byLoc.get(l.id)?.length ?? 0) > 0)
      .map((l) => ({ location: l, slabs: byLoc.get(l.id) ?? [] }));
  }, [slabs.data, lookups.locations, materialId]);

  const materialFilter = (
    <SelectField
      label={<span className="sr-only">Matière</span>}
      value={materialId}
      allowNone
      noneLabel="Toutes les matières"
      onChange={setMaterialId}
      options={lookups.materials.map((m) => ({ value: m.id, label: m.name }))}
      className="min-w-[220px]"
    />
  );

  return (
    <div>
      <PageHeader
        title="Blocs & tranches"
        description="Chaque tranche a son code, son QR, ses m² et son emplacement."
        icon={Layers}
        primaryAction={{
          label: 'Nouvelle tranche',
          icon: Plus,
          permission: 'stock.create',
          onClick: () => setWizard(true),
        }}
        actions={
          <Button variant="outline" asChild>
            <Link to="/stock/scanner">
              <QrCode /> Scanner
            </Link>
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard
          label="Disponible"
          value={formatM2(totals.available, 0)}
          loading={slabs.isPending}
          hint={`${counts.disponible ?? 0} tr.`}
          onClick={() => setStatus('disponible')}
        />
        <StatCard
          label="Réservé"
          value={formatM2(totals.reserved, 0)}
          loading={slabs.isPending}
          hint={`${counts.reservee ?? 0} tr.`}
          onClick={() => setStatus('reservee')}
        />
        <StatCard
          label="En découpe"
          value={formatM2(totals.cutting, 0)}
          loading={slabs.isPending}
          hint={`${counts.en_decoupe ?? 0} tr.`}
          onClick={() => setStatus('en_decoupe')}
        />
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) =>
          setParams(
            (p) => {
              p.set('vue', v);
              return p;
            },
            { replace: true },
          )
        }
      >
        <TabsList>
          <TabsTrigger value="liste">
            <Layers className="h-4 w-4" /> Tranches
          </TabsTrigger>
          <TabsTrigger value="parc">
            <MapPin className="h-4 w-4" /> Parc
          </TabsTrigger>
          <TabsTrigger value="blocs">
            <Boxes className="h-4 w-4" /> Blocs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="liste">
          <DataTable
            data={rows}
            columns={columns}
            loading={slabs.isPending}
            error={slabs.error}
            onRetry={() => void slabs.refetch()}
            onRowClick={(s) => navigate(`/stock/tranches/${s.id}`)}
            searchable
            searchPlaceholder="Code, lot…"
            exportFileName="tranches"
            toolbar={
              <div className="flex flex-col gap-2 md:flex-row md:items-center">
                <Chips<StatusFilter>
                  ariaLabel="Statut"
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: 'stock', label: 'En stock' },
                    ...SLAB_STATUSES.map((s) => ({
                      value: s,
                      label: SLAB_STATUS_LABELS[s],
                      count: counts[s] ?? 0,
                    })),
                    { value: 'all', label: 'Toutes' },
                  ]}
                />
                {materialFilter}
              </div>
            }
            emptyState={
              <EmptyState
                icon={Layers}
                title="Aucune tranche pour ce filtre"
                action={
                  <Button variant="outline" onClick={() => setStatus('all')}>
                    Voir toutes les tranches
                  </Button>
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="parc">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            {materialFilter}
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              {(['disponible', 'reservee', 'en_decoupe', 'rebut'] as const).map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={cn('h-2.5 w-2.5 rounded-full', DOT[s])} /> {SLAB_STATUS_LABELS[s]}
                </span>
              ))}
            </div>
          </div>
          <QueryState
            query={slabs}
            empty={<EmptyState icon={MapPin} title="Parc vide" />}
          >
            {() => (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {parc.map(({ location, slabs: list }) => {
                  const area = list.reduce((a, s) => a + s.area_m2, 0);
                  const fill = location.capacity ? (list.length / location.capacity) * 100 : 0;
                  return (
                    <Card key={location.id} className="flex flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display font-semibold">{location.code}</p>
                          <p className="text-xs text-muted-foreground">{location.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="num text-sm font-medium">{formatM2(area, 1)}</p>
                          <p className="num text-xs text-muted-foreground">
                            {list.length}
                            {location.capacity ? ` / ${location.capacity}` : ''} tr.
                          </p>
                        </div>
                      </div>
                      {location.capacity ? (
                        <Progress value={fill} tone={fill > 90 ? 'danger' : fill > 70 ? 'warning' : 'gold'} />
                      ) : null}
                      {list.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Emplacement libre</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {list.map((s) => (
                            <Link
                              key={s.id}
                              to={`/stock/tranches/${s.id}`}
                              title={`${s.code} · ${lookups.materialName(s.material_id)} · ${formatM2(s.area_m2)} · ${SLAB_STATUS_LABELS[s.status]}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs hover:border-primary/50"
                            >
                              <span className={cn('h-2 w-2 rounded-full', DOT[s.status])} />
                              <span className="num">{s.code.replace(/^TR-0*/, '')}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </QueryState>
        </TabsContent>

        <TabsContent value="blocs">
          <DataTable
            data={blocks.data}
            columns={blockColumns}
            loading={blocks.isPending}
            error={blocks.error}
            onRetry={() => void blocks.refetch()}
            onRowClick={setBlock}
            searchable
            exportFileName="blocs"
            emptyState={<EmptyState icon={Boxes} title="Aucun bloc" />}
          />
        </TabsContent>
      </Tabs>

      <Sheet open={!!block} onOpenChange={(o) => !o && setBlock(null)}>
        <SheetContent side="right">
          {block && (
            renderBlockSheet(block, (slabs.data ?? []).filter((s) => s.block_id === block.id))
          )}
        </SheetContent>
      </Sheet>
      <SlabWizardDialog open={wizardOpen} onOpenChange={setWizard} />
    </div>
  );

  function renderBlockSheet(b: Block, list: Slab[]) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <SheetTitle className="font-display text-xl font-semibold">Bloc {b.code}</SheetTitle>
          <SheetDescription>{lookups.materialName(b.material_id)} · lot {b.lot}</SheetDescription>
        </div>
        <div>
          <InfoRow label="Dimensions">{formatDimensions(b.length_mm, b.width_mm, b.height_mm)}</InfoRow>
          <InfoRow label="Poids">{b.weight_kg ? `${formatNumber(b.weight_kg)} kg` : '—'}</InfoRow>
          <InfoRow label="Statut">{BLOCK_STATUS_LABELS[b.status]}</InfoRow>
          <InfoRow label="Reçu le">{formatDate(b.received_at)}</InfoRow>
          <InfoRow label="Emplacement">{lookups.locationCode(b.location_id)}</InfoRow>
          {can('costs.view') && <InfoRow label="Coût">{formatMoney(b.cost)}</InfoRow>}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Tranches issues du bloc ({list.length})</p>
          <div className="flex flex-wrap gap-1.5">
            {list.length === 0 && <p className="text-xs text-muted-foreground">Aucune tranche liée.</p>}
            {list.map((s) => (
              <Link
                key={s.id}
                to={`/stock/tranches/${s.id}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs hover:border-primary/50"
              >
                <span className={cn('h-2 w-2 rounded-full', DOT[s.status])} />
                {s.code}
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }
}
