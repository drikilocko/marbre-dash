import { createColumnHelper } from '@tanstack/react-table';
import { ArrowLeftRight, ClipboardCheck, Coins, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Can, usePermissions } from '@/auth';
import {
  DataTable,
  EmptyState,
  FormWizard,
  notify,
  PageHeader,
  StatCard,
  useConfirm,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import { UNIT_LABELS, type EntityOf } from '@/domain';
import { formatDateTime, formatM2, formatMoney, formatNumber } from '@/lib/format';
import { parseScannedCode, stockValuation, type ValuationRow } from '../api/stockLogic';
import { useStockActions } from '../api/useStockActions';
import { Chips, NumberField, SelectField, TextField } from '../components/fields';
import { MOVEMENT_TONES, MOVEMENT_TYPE_LABELS, useStockLookups } from '../components/StockBits';

type Movement = EntityOf<'stock_movements'>;
type MovementType = Movement['type'];
const col = createColumnHelper<Movement>();
const vcol = createColumnHelper<ValuationRow>();

const ITEM_LABELS: Record<Movement['item_type'], string> = {
  slab: 'Tranche',
  block: 'Bloc',
  offcut: 'Chute',
  consumable: 'Consommable',
  material: 'Matière',
};

export default function MovementsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('vue') ?? 'historique';
  const movements = useList('stock_movements', {
    orderBy: { field: 'moved_at', direction: 'desc' },
    limit: 2000,
  });
  const consumables = useList('consumables', { orderBy: { field: 'name' } });
  const lookups = useStockLookups();
  const [type, setType] = useState<MovementType | 'all'>('all');
  const [wizard, setWizard] = useState(false);

  const itemLabel = useMemo(() => {
    const cons = new Map((consumables.data ?? []).map((c) => [c.id, c.name]));
    return (m: Movement) =>
      m.item_type === 'consumable' ? (cons.get(m.item_id) ?? m.reference ?? '—') : (m.reference ?? '—');
  }, [consumables.data]);

  const rows = useMemo(
    () => (movements.data ?? []).filter((m) => type === 'all' || m.type === type),
    [movements.data, type],
  );

  const columns = useMemo(
    () => [
      col.accessor('moved_at', {
        header: 'Date',
        cell: (c) => formatDateTime(c.getValue()),
        meta: { mobile: 'secondary' },
      }),
      col.accessor('type', {
        header: 'Type',
        cell: (c) => <Badge tone={MOVEMENT_TONES[c.getValue()]}>{MOVEMENT_TYPE_LABELS[c.getValue()]}</Badge>,
        meta: { mobile: 'trailing', exportValue: (m) => MOVEMENT_TYPE_LABELS[m.type] },
      }),
      col.accessor((m) => `${ITEM_LABELS[m.item_type]} ${itemLabel(m)}`, {
        id: 'item',
        header: 'Article',
        meta: { mobile: 'primary' },
      }),
      col.accessor((m) => lookups.materialName(m.material_id), {
        id: 'material',
        header: 'Matière',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('quantity', {
        header: 'Quantité',
        cell: (c) => `${formatNumber(c.getValue(), c.row.original.unit === 'm2' ? 2 : 0)} ${UNIT_LABELS[c.row.original.unit]}`,
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor(
        (m) =>
          m.type === 'transfert'
            ? `${lookups.locationCode(m.from_location_id)} → ${lookups.locationCode(m.to_location_id)}`
            : lookups.locationCode(m.to_location_id ?? m.from_location_id),
        { id: 'location', header: 'Emplacement', meta: { mobile: 'hidden' } },
      ),
      col.accessor('notes', { header: 'Motif', cell: (c) => c.getValue() ?? '', meta: { mobile: 'hidden' } }),
    ],
    [lookups, itemLabel],
  );

  return (
    <div>
      <PageHeader
        title="Mouvements & inventaire"
        description="Toutes les entrées, sorties, transferts et ajustements, avec la valorisation CMUP."
        icon={ArrowLeftRight}
        primaryAction={{
          label: 'Nouveau mouvement',
          icon: Plus,
          permission: 'stock.update',
          onClick: () => setWizard(true),
        }}
      />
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
          <TabsTrigger value="historique">
            <ArrowLeftRight className="h-4 w-4" /> Historique
          </TabsTrigger>
          <TabsTrigger value="inventaire">
            <ClipboardCheck className="h-4 w-4" /> Inventaire
          </TabsTrigger>
          <Can I="costs.view">
            <TabsTrigger value="valorisation">
              <Coins className="h-4 w-4" /> Valorisation
            </TabsTrigger>
          </Can>
        </TabsList>
        <TabsContent value="historique">
          <DataTable
            data={rows}
            columns={columns}
            loading={movements.isPending}
            error={movements.error}
            onRetry={() => void movements.refetch()}
            searchable
            exportFileName="mouvements-stock"
            toolbar={
              <Chips<MovementType | 'all'>
                ariaLabel="Type de mouvement"
                value={type}
                onChange={setType}
                options={[
                  { value: 'all', label: 'Tous' },
                  ...(['entree', 'sortie', 'transfert', 'ajustement'] as const).map((t) => ({
                    value: t,
                    label: MOVEMENT_TYPE_LABELS[t],
                  })),
                ]}
              />
            }
            emptyState={
              <EmptyState
                icon={ArrowLeftRight}
                title="Aucun mouvement"
                description="Chaque réception, sortie ou transfert apparaîtra ici."
              />
            }
          />
        </TabsContent>
        <TabsContent value="inventaire">
          <InventoryPanel />
        </TabsContent>
        <Can I="costs.view">
          <TabsContent value="valorisation">
            <ValuationPanel />
          </TabsContent>
        </Can>
      </Tabs>
      <MovementWizard open={wizard} onOpenChange={setWizard} />
    </div>
  );
}

/* --------------------------------- Valorisation --------------------------------- */

function ValuationPanel() {
  const materials = useList('materials');
  const slabs = useList('slabs', { where: { status: ['disponible', 'reservee', 'en_decoupe'] } });
  const consumables = useList('consumables');
  const lookups = useStockLookups();
  const val = useMemo(
    () => stockValuation(materials.data ?? [], slabs.data ?? [], consumables.data ?? []),
    [materials.data, slabs.data, consumables.data],
  );
  const loading = materials.isPending || slabs.isPending || consumables.isPending;
  const columns = useMemo(
    () => [
      vcol.accessor((r) => lookups.materialName(r.material_id), {
        id: 'material',
        header: 'Matière',
        meta: { mobile: 'primary' },
      }),
      vcol.accessor('area_m2', {
        header: 'Surface en stock',
        cell: (c) => formatM2(c.getValue()),
        meta: { align: 'right', mobile: 'secondary' },
      }),
      vcol.accessor('cmup_m2', {
        header: 'CMUP / m²',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      vcol.accessor('value', {
        header: 'Valeur',
        cell: (c) => <span className="font-medium">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [lookups],
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Valeur totale du stock" value={formatMoney(val.total, { compact: true })} icon={Coins} loading={loading} />
        <StatCard label="Tranches (CMUP)" value={formatMoney(val.slabsTotal, { compact: true })} loading={loading} />
        <StatCard label="Consommables" value={formatMoney(val.consumablesTotal, { compact: true })} loading={loading} />
      </div>
      <DataTable
        data={val.rows}
        columns={columns}
        loading={loading}
        error={materials.error ?? slabs.error}
        exportFileName="valorisation-stock"
        initialSort={[{ id: 'value', desc: true }]}
        emptyState={<EmptyState icon={Coins} title="Stock vide" />}
      />
    </div>
  );
}

/* ---------------------------------- Inventaire ---------------------------------- */

function InventoryPanel() {
  const [mode, setMode] = useState<'emplacement' | 'consommables'>('emplacement');
  return (
    <div className="flex flex-col gap-4">
      <Chips
        ariaLabel="Type d'inventaire"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'emplacement', label: 'Tranches par emplacement' },
          { value: 'consommables', label: 'Consommables' },
        ]}
      />
      {mode === 'emplacement' ? <LocationInventory /> : <ConsumableInventory />}
    </div>
  );
}

function LocationInventory() {
  const lookups = useStockLookups();
  const { run } = useStockActions();
  const { can } = usePermissions();
  const confirm = useConfirm();
  const [locationId, setLocationId] = useState<string | null>(null);
  const slabs = useList(
    'slabs',
    { where: { location_id: locationId ?? '', status: ['disponible', 'reservee', 'en_decoupe'] } },
    { enabled: Boolean(locationId) },
  );
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [scan, setScan] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => setPresent(new Set()), [locationId]);

  const list = slabs.data ?? [];
  const onScan = () => {
    const code = parseScannedCode(scan);
    const hit = list.find((s) => s.code.toUpperCase() === code);
    if (hit) {
      setPresent((p) => new Set(p).add(hit.id));
      notify.success(`${hit.code} pointée`);
    } else notify.info('Tranche absente de cet emplacement', code);
    setScan('');
  };
  const validate = async () => {
    if (!locationId) return;
    const missing = list.length - present.size;
    if (
      missing > 0 &&
      !(await confirm({
        title: `${missing} tranche(s) non pointée(s)`,
        description: 'Elles seront retirées de cet emplacement (ajustement tracé).',
      }))
    )
      return;
    setSaving(true);
    try {
      const n = await run((a) => a.slabLocationInventory(locationId, list, present));
      notify.success('Inventaire validé', n ? `${n} écart(s) enregistré(s).` : 'Aucun écart.');
      setPresent(new Set());
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventaire d'un chevalet</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid gap-3 md:grid-cols-2">
          <SelectField
            label="Emplacement"
            value={locationId}
            onChange={setLocationId}
            options={lookups.locations.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
          />
          {locationId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onScan();
              }}
              className="flex items-end gap-2"
            >
              <TextField label="Scanner ou saisir un code" value={scan} onChange={setScan} placeholder="TR-00012" className="flex-1" />
              <Button type="submit" variant="outline">
                Pointer
              </Button>
            </form>
          )}
        </div>
        {!locationId ? (
          <EmptyState icon={ClipboardCheck} title="Choisissez un emplacement à inventorier" />
        ) : slabs.isPending ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : list.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="Emplacement vide" />
        ) : (
          <>
            <p className="num text-sm text-muted-foreground">
              {present.size} / {list.length} pointée(s)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((s) => (
                <label
                  key={s.id}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-border px-3 hover:border-primary/40"
                >
                  <Checkbox
                    checked={present.has(s.id)}
                    onCheckedChange={(v) =>
                      setPresent((p) => {
                        const n = new Set(p);
                        if (v) n.add(s.id);
                        else n.delete(s.id);
                        return n;
                      })
                    }
                  />
                  <span className="num font-medium">{s.code}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {lookups.materialName(s.material_id)} · {formatM2(s.area_m2)}
                  </span>
                </label>
              ))}
            </div>
            {can('stock.update') && (
              <Button size="lg" className="self-end" loading={saving} onClick={() => void validate()}>
                Valider l'inventaire
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ConsumableInventory() {
  const items = useList('consumables', { orderBy: { field: 'name' } });
  const { run } = useStockActions();
  const { can } = usePermissions();
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const entered = (items.data ?? []).filter((c) => counts[c.id] !== undefined && counts[c.id] !== '');
  const save = async () => {
    setSaving(true);
    try {
      const n = await run((a) =>
        a.consumableInventory(entered.map((item) => ({ item, counted: Number(counts[item.id]) }))),
      );
      notify.success('Inventaire enregistré', `${n} ajustement(s).`);
      setCounts({});
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Comptage des consommables</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {items.isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {(items.data ?? []).map((c) => {
          const v = counts[c.id];
          const delta = v !== undefined && v !== '' ? Number(v) - c.quantity : null;
          return (
            <div key={c.id} className="grid grid-cols-[1fr_120px] items-center gap-3 border-b border-border/60 py-2 last:border-0 md:grid-cols-[1fr_120px_140px_100px]">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">{c.code}</p>
              </div>
              <p className="num hidden text-right text-sm text-muted-foreground md:block">
                Théorique {formatNumber(c.quantity)} {UNIT_LABELS[c.unit]}
              </p>
              <Input
                type="number"
                inputMode="decimal"
                aria-label={`Quantité comptée ${c.name}`}
                placeholder={String(c.quantity)}
                value={v ?? ''}
                onChange={(e) => setCounts((s) => ({ ...s, [c.id]: e.target.value }))}
              />
              <p className={`num hidden text-right text-sm md:block ${delta ? (delta > 0 ? 'text-success' : 'text-danger') : 'text-muted-foreground'}`}>
                {delta === null ? '' : delta === 0 ? '=' : `${delta > 0 ? '+' : ''}${formatNumber(delta)}`}
              </p>
            </div>
          );
        })}
        {can('stock.update') && (
          <Button size="lg" className="mt-2 self-end" disabled={!entered.length} loading={saving} onClick={() => void save()}>
            Enregistrer {entered.length ? `(${entered.length})` : ''}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/* -------------------------------- Assistant mouvement -------------------------------- */

function MovementWizard({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const lookups = useStockLookups();
  const consumables = useList('consumables', { orderBy: { field: 'name' } }, { enabled: open });
  const slabs = useList('slabs', { where: { status: ['disponible', 'reservee', 'en_decoupe'] } }, { enabled: open });
  const { run } = useStockActions();
  const [type, setType] = useState<MovementType>('sortie');
  const [kind, setKind] = useState<'consumable' | 'slab'>('consumable');
  const [itemId, setItemId] = useState<string | null>(null);
  const [slabCode, setSlabCode] = useState('');
  const [qty, setQty] = useState<number | null>(1);
  const [dest, setDest] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setItemId(null);
      setSlabCode('');
      setQty(1);
      setDest(null);
      setNotes('');
      setError(undefined);
    }
  }, [open]);

  const slab = (slabs.data ?? []).find((s) => s.code.toUpperCase() === parseScannedCode(slabCode));
  const consumable = (consumables.data ?? []).find((c) => c.id === itemId);
  const slabAllowed = type === 'transfert' || type === 'sortie';

  const submit = async () => {
    setSaving(true);
    try {
      if (kind === 'slab' && slab) {
        if (type === 'transfert' && dest) await run((a) => a.moveSlab(slab, dest));
        else await run((a) => a.sellSlab(slab, notes.trim() || null));
      } else if (consumable) {
        if (type === 'transfert' && dest) await run((a) => a.moveConsumable(consumable, dest));
        else if (type !== 'transfert') {
          const q = type === 'ajustement' ? (qty ?? 0) - consumable.quantity : (qty ?? 0);
          await run((a) => a.consumableMovement(consumable, type, q, notes.trim() || null));
        }
      }
      notify.success('Mouvement enregistré');
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>Nouveau mouvement</DialogTitle>
          <DialogDescription>Trois étapes : le type, l'article, la quantité.</DialogDescription>
        </DialogHeader>
        <FormWizard
          submitLabel="Enregistrer le mouvement"
          submitting={saving}
          onCancel={() => onOpenChange(false)}
          onSubmit={submit}
          steps={[
            {
              id: 'type',
              title: 'Type',
              content: (
                <div className="grid grid-cols-2 gap-2">
                  {(['entree', 'sortie', 'transfert', 'ajustement'] as const).map((t) => (
                    <Button
                      key={t}
                      size="xl"
                      variant="outline"
                      aria-pressed={type === t}
                      className={type === t ? 'border-primary bg-primary/10 text-primary-ink' : ''}
                      onClick={() => {
                        setType(t);
                        if (t === 'entree' || t === 'ajustement') setKind('consumable');
                      }}
                    >
                      {MOVEMENT_TYPE_LABELS[t]}
                    </Button>
                  ))}
                  <p className="col-span-2 text-xs text-muted-foreground">
                    Les entrées de tranches se font par la réception d'un bon de commande ou « Nouvelle tranche ».
                  </p>
                </div>
              ),
            },
            {
              id: 'article',
              title: 'Article',
              validate: () => {
                const ok = kind === 'slab' ? Boolean(slab) : Boolean(consumable);
                setError(ok ? undefined : kind === 'slab' ? 'Code de tranche introuvable en stock.' : 'Choisissez un article.');
                return ok;
              },
              content: (
                <>
                  {slabAllowed && (
                    <Chips
                      ariaLabel="Nature de l'article"
                      value={kind}
                      onChange={setKind}
                      options={[
                        { value: 'consumable', label: 'Consommable' },
                        { value: 'slab', label: 'Tranche' },
                      ]}
                    />
                  )}
                  {kind === 'slab' ? (
                    <TextField
                      label="Code de la tranche"
                      autoFocus
                      value={slabCode}
                      onChange={setSlabCode}
                      error={error}
                      placeholder="TR-00012 (ou scannez le QR)"
                      hint={slab ? `${lookups.materialName(slab.material_id)} · ${formatM2(slab.area_m2)} · ${lookups.locationCode(slab.location_id)}` : undefined}
                    />
                  ) : (
                    <SelectField
                      label="Consommable"
                      value={itemId}
                      error={error}
                      onChange={setItemId}
                      options={(consumables.data ?? []).map((c) => ({
                        value: c.id,
                        label: c.name,
                        hint: `${formatNumber(c.quantity)} ${UNIT_LABELS[c.unit]}`,
                      }))}
                    />
                  )}
                </>
              ),
            },
            {
              id: 'quantite',
              title: type === 'transfert' ? 'Destination' : 'Quantité',
              validate: () => {
                if (type === 'transfert') return Boolean(dest);
                if (kind === 'slab') return true;
                return qty !== null && (type === 'ajustement' ? qty >= 0 : qty > 0);
              },
              content: (
                <>
                  {type === 'transfert' ? (
                    <SelectField
                      label="Vers l'emplacement"
                      required
                      value={dest}
                      onChange={setDest}
                      options={lookups.locations.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
                    />
                  ) : kind === 'slab' ? (
                    <p className="text-sm text-muted-foreground">
                      La tranche {slab?.code} ({formatM2(slab?.area_m2)}) sera sortie du stock.
                    </p>
                  ) : (
                    <NumberField
                      label={type === 'ajustement' ? 'Quantité réelle comptée' : 'Quantité'}
                      unit={consumable ? UNIT_LABELS[consumable.unit] : undefined}
                      value={qty}
                      onChange={setQty}
                      hint={consumable ? `En stock : ${formatNumber(consumable.quantity)}` : undefined}
                    />
                  )}
                  <TextField label="Motif" value={notes} onChange={setNotes} placeholder="Ex. chantier, casse, retour…" />
                </>
              ),
            },
          ]}
        />
      </DialogContent>
    </Dialog>
  );
}
