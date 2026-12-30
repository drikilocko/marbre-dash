import { createColumnHelper } from '@tanstack/react-table';
import { ArrowLeft, Bookmark, BookmarkX, Layers, MapPin, Scissors, ShoppingCart } from 'lucide-react';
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
  useConfirm,
  type PrimaryAction,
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
import { useEntity, useList } from '@/data/hooks';
import { FINISH_LABELS, type EntityOf } from '@/domain';
import { formatDate, formatDateTime, formatDimensions, formatM2, formatMoney } from '@/lib/format';
import { slabQrPayload } from '../api/stockLogic';
import { useStockActions } from '../api/useStockActions';
import { InfoRow, SelectField } from '../components/fields';
import { PrintLabelButton, QrCode } from '../components/QrLabel';
import {
  MOVEMENT_TONES,
  MOVEMENT_TYPE_LABELS,
  MaterialSwatch,
  SlabStatusBadge,
  useStockLookups,
} from '../components/StockBits';

type Movement = EntityOf<'stock_movements'>;
const col = createColumnHelper<Movement>();

export default function SlabDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const slab = useEntity('slabs', id);
  const movements = useList('stock_movements', {
    where: { item_id: id ?? '' },
    orderBy: { field: 'moved_at', direction: 'desc' },
  });
  const lookups = useStockLookups();
  const { run } = useStockActions();
  const confirm = useConfirm();
  const canUpdate = usePermission('stock.update');
  const [dialog, setDialog] = useState<'reserve' | 'move' | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const columns = useMemo(
    () => [
      col.accessor('moved_at', {
        header: 'Date',
        cell: (c) => formatDateTime(c.getValue()),
        meta: { mobile: 'secondary' },
      }),
      col.accessor('type', {
        header: 'Mouvement',
        cell: (c) => <Badge tone={MOVEMENT_TONES[c.getValue()]}>{MOVEMENT_TYPE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'primary' },
      }),
      col.accessor(
        (m) =>
          m.type === 'transfert'
            ? `${lookups.locationCode(m.from_location_id)} → ${lookups.locationCode(m.to_location_id)}`
            : (m.notes ?? m.reference ?? ''),
        { id: 'detail', header: 'Détail', meta: { mobile: 'trailing' } },
      ),
    ],
    [lookups],
  );

  if (slab.isPending) return <LoadingState rows={6} />;
  if (slab.isError) return <ErrorState error={slab.error} onRetry={() => void slab.refetch()} />;
  const s = slab.data;
  if (!s)
    return (
      <EmptyState
        icon={Layers}
        title="Tranche introuvable"
        description="Le code scanné ne correspond à aucune tranche."
        action={
          <Button variant="outline" asChild>
            <Link to="/stock/tranches">Retour aux tranches</Link>
          </Button>
        }
      />
    );
  const material = lookups.materialById.get(s.material_id);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      notify.success(label);
      setDialog(null);
      setTarget(null);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };

  let primary: PrimaryAction | undefined;
  if (s.status === 'disponible')
    primary = {
      label: 'Réserver la tranche',
      icon: Bookmark,
      permission: 'stock.update',
      onClick: () => setDialog('reserve'),
    };
  else if (s.status === 'reservee')
    primary = {
      label: 'Lancer la découpe',
      icon: Scissors,
      permission: 'stock.update',
      onClick: () => void act('Tranche passée en découpe', () => run((a) => a.startCutting(s))),
    };
  else if (s.status === 'en_decoupe')
    primary = {
      label: 'Sortir du stock',
      icon: ShoppingCart,
      permission: 'stock.update',
      onClick: async () => {
        if (
          await confirm({
            title: `Sortir ${s.code} du stock ?`,
            description: 'La tranche passe en « vendue » et un mouvement de sortie est enregistré.',
          })
        )
          void act('Sortie de stock enregistrée', () => run((a) => a.sellSlab(s)));
      },
    };

  const labelLines = [
    { label: 'Matière', value: material?.name ?? '—' },
    { label: 'Dimensions', value: formatDimensions(s.length_mm, s.width_mm, s.thickness_mm) },
    { label: 'Surface', value: formatM2(s.area_m2) },
    { label: 'Lot', value: s.lot },
  ];

  return (
    <div>
      <PageHeader
        title={`Tranche ${s.code}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {material ? (
              <Link to={`/stock/matieres/${material.id}`} className="hover:text-primary-ink">
                {material.name}
              </Link>
            ) : (
              '—'
            )}
            · lot {s.lot} <SlabStatusBadge status={s.status} />
          </span>
        }
        icon={Layers}
        primaryAction={primary}
        actions={
          <Button variant="ghost" onClick={() => navigate('/stock/tranches')}>
            <ArrowLeft /> Tranches
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <Card className="overflow-hidden">
            <div className="grid md:grid-cols-[260px_1fr]">
              <div className="h-48 md:h-full">
                {material ? (
                  <MaterialSwatch material={{ ...material, photo_url: s.photo_url ?? material.photo_url }} />
                ) : null}
              </div>
              <CardContent className="pt-5">
                <div className="mb-4 rounded-control border border-primary/25 bg-primary/10 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Surface</p>
                  <p className="num font-display text-3xl font-semibold text-primary-ink">
                    {formatM2(s.area_m2)}
                  </p>
                  <p className="num text-sm text-muted-foreground">
                    {formatDimensions(s.length_mm, s.width_mm, s.thickness_mm)}
                  </p>
                </div>
                <InfoRow label="Finition">{FINISH_LABELS[s.finish]}</InfoRow>
                <InfoRow label="Emplacement">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {lookups.locationCode(s.location_id)}
                  </span>
                </InfoRow>
                <InfoRow label="Projet">
                  {s.reserved_project_id ? (
                    <Link to={`/projets/${s.reserved_project_id}`} className="text-primary-ink hover:underline">
                      {lookups.projectLabel(s.reserved_project_id)}
                    </Link>
                  ) : (
                    '—'
                  )}
                </InfoRow>
                <InfoRow label="Reçue le">{formatDate(s.received_at)}</InfoRow>
                <Can I="costs.view">
                  <InfoRow label="Coût de la tranche">{formatMoney(s.unit_cost)}</InfoRow>
                  <InfoRow label="Coût au m²">
                    {formatMoney(s.area_m2 ? Math.round(s.unit_cost / s.area_m2) : 0)}
                  </InfoRow>
                </Can>
              </CardContent>
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Historique des mouvements</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={movements.data}
                columns={columns}
                loading={movements.isPending}
                error={movements.error}
                onRetry={() => void movements.refetch()}
                pageSize={8}
                emptyState={<EmptyState title="Aucun mouvement enregistré" />}
              />
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col items-center gap-3 p-5">
            <QrCode value={slabQrPayload(s.code)} className="w-44" title={`QR de ${s.code}`} />
            <p className="num font-display text-lg font-semibold">{s.code}</p>
            <PrintLabelButton payload={slabQrPayload(s.code)} code={s.code} lines={labelLines} />
          </Card>
          {canUpdate && s.status !== 'vendue' && (
            <Card className="flex flex-col gap-2 p-4">
              <p className="text-sm font-medium">Autres actions</p>
              <Button variant="outline" onClick={() => setDialog('move')}>
                <MapPin /> Déplacer
              </Button>
              {(s.status === 'reservee' || s.status === 'en_decoupe') && (
                <Button
                  variant="outline"
                  loading={busy}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: 'Libérer la tranche ?',
                        description: 'Elle redevient disponible pour les autres projets.',
                      })
                    )
                      void act('Tranche libérée', () => run((a) => a.releaseSlab(s)));
                  }}
                >
                  <BookmarkX /> Libérer la tranche
                </Button>
              )}
            </Card>
          )}
        </div>
      </div>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === 'reserve' ? 'Réserver pour un projet' : 'Déplacer la tranche'}</DialogTitle>
            <DialogDescription>
              {dialog === 'reserve'
                ? 'La tranche disparaît du stock disponible.'
                : 'Un mouvement de transfert est enregistré.'}
            </DialogDescription>
          </DialogHeader>
          {dialog === 'reserve' ? (
            <SelectField
              label="Projet"
              required
              value={target}
              onChange={setTarget}
              options={lookups.projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
              hint={lookups.projects.length ? undefined : 'Aucun projet en cours visible.'}
            />
          ) : (
            <SelectField
              label="Nouvel emplacement"
              required
              value={target}
              onChange={setTarget}
              options={lookups.locations
                .filter((l) => l.id !== s.location_id && l.is_active)
                .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
            />
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Annuler
            </Button>
            <Button
              size="lg"
              disabled={!target}
              loading={busy}
              onClick={() =>
                target &&
                void act(
                  dialog === 'reserve' ? 'Tranche réservée' : 'Tranche déplacée',
                  () =>
                    run((a) => (dialog === 'reserve' ? a.reserveSlab(s, target) : a.moveSlab(s, target))),
                )
              }
            >
              {dialog === 'reserve' ? 'Réserver' : 'Déplacer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
