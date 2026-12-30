import { Plus, RotateCw, Scissors, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import { EmptyState, notify, PageHeader, QueryState, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { useList, useUpdate } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { formatDimensions, formatM2 } from '@/lib/format';
import { searchOffcuts, slabArea } from '../api/stockLogic';
import { useStockActions } from '../api/useStockActions';
import { Chips, InfoRow, NumberField, SelectField } from '../components/fields';
import { PrintLabelButton } from '../components/QrLabel';
import { MaterialSwatch, OffcutStatusBadge, useStockLookups } from '../components/StockBits';

type Offcut = EntityOf<'offcuts'>;
type StatusFilter = 'disponible' | 'tous';

export default function OffcutsPage() {
  const [params] = useSearchParams();
  const offcuts = useList('offcuts', { orderBy: { field: 'area_m2' } });
  const lookups = useStockLookups();
  const [minLength, setMinLength] = useState<number | null>(null);
  const [minWidth, setMinWidth] = useState<number | null>(null);
  const [materialId, setMaterialId] = useState<string | null>(params.get('matiere'));
  const [thickness, setThickness] = useState<number | null>(null);
  const [rotation, setRotation] = useState(true);
  const [status, setStatus] = useState<StatusFilter>('disponible');
  const [selected, setSelected] = useState<Offcut | null>(null);
  const [creating, setCreating] = useState(false);

  const results = useMemo(
    () =>
      searchOffcuts(offcuts.data ?? [], {
        minLength,
        minWidth,
        materialId,
        thicknessMm: thickness,
        allowRotation: rotation,
        statuses: status === 'disponible' ? ['disponible'] : ['disponible', 'reservee', 'utilisee', 'rebut'],
      }),
    [offcuts.data, minLength, minWidth, materialId, thickness, rotation, status],
  );
  const totalArea = results.reduce((a, o) => a + o.area_m2, 0);
  const searching = Boolean(minLength || minWidth);

  return (
    <div>
      <PageHeader
        title="Chutes"
        description="Retrouvez en un instant la chute qui convient avant d'entamer une tranche."
        icon={Scissors}
        primaryAction={{
          label: 'Nouvelle chute',
          icon: Plus,
          permission: 'stock.create',
          onClick: () => setCreating(true),
        }}
      />
      <Card className="mb-4 p-4">
        <p className="mb-3 flex items-center gap-2 font-display font-semibold">
          <Search className="h-4 w-4 text-primary-ink" /> Quelle chute fait au moins…
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumberField label="Longueur min." unit="mm" value={minLength} onChange={setMinLength} placeholder="600" />
          <NumberField label="Largeur min." unit="mm" value={minWidth} onChange={setMinWidth} placeholder="400" />
          <SelectField
            label="Matière"
            allowNone
            noneLabel="Toutes"
            value={materialId}
            onChange={setMaterialId}
            options={lookups.materials.map((m) => ({ value: m.id, label: m.name }))}
          />
          <SelectField
            label="Épaisseur"
            allowNone
            noneLabel="Toutes"
            value={thickness ? String(thickness) : null}
            onChange={(v) => setThickness(v ? Number(v) : null)}
            options={[12, 20, 30].map((t) => ({ value: String(t), label: `${t / 10} cm` }))}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <Switch checked={rotation} onCheckedChange={setRotation} aria-label="Autoriser la rotation" />
            <RotateCw className="h-4 w-4 text-muted-foreground" /> Pièce tournable (sans sens de veinage)
          </label>
          <Chips<StatusFilter>
            ariaLabel="Statut"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'disponible', label: 'Disponibles' },
              { value: 'tous', label: 'Toutes' },
            ]}
          />
        </div>
      </Card>

      <QueryState
        query={offcuts}
        empty={
          <EmptyState
            icon={Scissors}
            title="Aucune chute enregistrée"
            description="Les chutes sont créées au calepinage ou à la main."
            action={<Button onClick={() => setCreating(true)}>Nouvelle chute</Button>}
          />
        }
      >
        {() => (
          <>
            <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
              {results.length} chute(s){searching ? ' qui conviennent' : ''} · {formatM2(totalArea)}
              {searching && results.length > 0 && ' — la plus petite qui convient est proposée en premier.'}
            </p>
            {results.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Aucune chute ne convient"
                description="Il faudra entamer une tranche : réduisez les dimensions ou changez de matière."
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {results.map((o, i) => {
                  const mat = lookups.materialById.get(o.material_id);
                  return (
                    <Card
                      key={o.id}
                      interactive
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelected(o)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelected(o)}
                      className={`cursor-pointer overflow-hidden ${searching && i === 0 ? 'ring-2 ring-primary' : ''}`}
                    >
                      <div className="relative h-20">
                        {mat && <MaterialSwatch material={mat} />}
                        <span className="absolute right-2 top-2">
                          <OffcutStatusBadge status={o.status} />
                        </span>
                      </div>
                      <div className="p-3">
                        <p className="num font-display font-semibold">{o.code}</p>
                        <p className="truncate text-xs text-muted-foreground">{mat?.name ?? '—'}</p>
                        <p className="num mt-1 text-sm">{formatDimensions(o.length_mm, o.width_mm)}</p>
                        <p className="num text-xs text-muted-foreground">
                          {formatM2(o.area_m2)} · {o.thickness_mm / 10} cm · {lookups.locationCode(o.location_id)}
                        </p>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}
      </QueryState>

      <Sheet open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        <SheetContent side="right">
          {selected && <OffcutSheet offcut={selected} onDone={() => setSelected(null)} />}
        </SheetContent>
      </Sheet>
      <OffcutDialog open={creating} onOpenChange={setCreating} defaultMaterial={materialId} />
    </div>
  );
}

function OffcutSheet({ offcut, onDone }: { offcut: Offcut; onDone: () => void }) {
  const lookups = useStockLookups();
  const update = useUpdate('offcuts');
  const confirm = useConfirm();
  const canUpdate = usePermission('stock.update');
  const setStatus = async (status: Offcut['status'], label: string) => {
    try {
      await update.mutateAsync({ id: offcut.id, patch: { status } });
      notify.undoable(label, () => void update.mutateAsync({ id: offcut.id, patch: { status: offcut.status } }));
      onDone();
    } catch (e) {
      notify.error(e);
    }
  };
  const mat = lookups.materialById.get(offcut.material_id);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <SheetTitle className="font-display text-xl font-semibold">Chute {offcut.code}</SheetTitle>
        <SheetDescription>{mat?.name ?? '—'}</SheetDescription>
      </div>
      <div>
        <InfoRow label="Dimensions">{formatDimensions(offcut.length_mm, offcut.width_mm, offcut.thickness_mm)}</InfoRow>
        <InfoRow label="Surface">{formatM2(offcut.area_m2)}</InfoRow>
        <InfoRow label="Emplacement">{lookups.locationCode(offcut.location_id)}</InfoRow>
        <InfoRow label="Statut">
          <OffcutStatusBadge status={offcut.status} />
        </InfoRow>
        {offcut.notes && <InfoRow label="Notes">{offcut.notes}</InfoRow>}
      </div>
      <div className="flex flex-col gap-2">
        {canUpdate && offcut.status === 'disponible' && (
          <>
            <Button size="lg" loading={update.isPending} onClick={() => void setStatus('utilisee', 'Chute utilisée')}>
              Utiliser cette chute
            </Button>
            <Button variant="outline" onClick={() => void setStatus('reservee', 'Chute réservée')}>
              Réserver
            </Button>
          </>
        )}
        {canUpdate && offcut.status === 'reservee' && (
          <Button variant="outline" onClick={() => void setStatus('disponible', 'Chute libérée')}>
            Libérer
          </Button>
        )}
        <PrintLabelButton
          payload={`ARTECH:CH:${offcut.code}`}
          code={offcut.code}
          lines={[
            { label: 'Matière', value: mat?.name ?? '—' },
            { label: 'Dimensions', value: formatDimensions(offcut.length_mm, offcut.width_mm, offcut.thickness_mm) },
          ]}
        />
        {canUpdate && offcut.status !== 'rebut' && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={async () => {
              if (await confirm({ title: 'Mettre la chute au rebut ?', destructive: true }))
                void setStatus('rebut', 'Chute mise au rebut');
            }}
          >
            Mettre au rebut
          </Button>
        )}
      </div>
    </div>
  );
}

function OffcutDialog({
  open,
  onOpenChange,
  defaultMaterial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultMaterial: string | null;
}) {
  const lookups = useStockLookups();
  const { run } = useStockActions();
  const [materialId, setMaterialId] = useState<string | null>(defaultMaterial);
  const [length, setLength] = useState<number | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [thickness, setThickness] = useState<number>(20);
  const [location, setLocation] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setMaterialId((m) => m ?? defaultMaterial);
  }, [open, defaultMaterial]);

  const ok = materialId && length && width && length >= 50 && width >= 50;
  const save = async () => {
    if (!ok) return;
    setSaving(true);
    try {
      const o = await run((a) =>
        a.createOffcut({
          material_id: materialId,
          length_mm: Math.round(Math.max(length, width)),
          width_mm: Math.round(Math.min(length, width)),
          thickness_mm: thickness,
          location_id: location,
        }),
      );
      notify.success(`Chute ${o.code} enregistrée`);
      onOpenChange(false);
      setLength(null);
      setWidth(null);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouvelle chute</DialogTitle>
          <DialogDescription>Code automatique, surface calculée.</DialogDescription>
        </DialogHeader>
        <SelectField
          label="Matière"
          required
          value={materialId}
          onChange={setMaterialId}
          options={lookups.materials.map((m) => ({ value: m.id, label: m.name }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Longueur" unit="mm" required value={length} onChange={setLength} />
          <NumberField label="Largeur" unit="mm" required value={width} onChange={setWidth} />
        </div>
        <Chips
          ariaLabel="Épaisseur"
          value={String(thickness)}
          onChange={(v) => setThickness(Number(v))}
          options={[12, 20, 30].map((t) => ({ value: String(t), label: `${t / 10} cm` }))}
        />
        <SelectField
          label="Rack"
          allowNone
          value={location}
          onChange={setLocation}
          options={lookups.locations
            .filter((l) => l.type === 'rack' || l.type === 'chevalet')
            .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
        />
        <p className="num text-sm text-muted-foreground">
          Surface : {formatM2(slabArea(length ?? 0, width ?? 0))}
        </p>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={!ok} loading={saving} onClick={() => void save()}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
