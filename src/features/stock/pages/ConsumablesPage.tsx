import { createColumnHelper } from '@tanstack/react-table';
import { ArrowDownToLine, ArrowUpFromLine, CircleAlert, Package, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Can, usePermissions } from '@/auth';
import { DataTable, EmptyState, notify, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useCreate, useList } from '@/data/hooks';
import { CONSUMABLE_CATEGORIES, UNIT_LABELS, UNITS, type EntityOf, type Unit } from '@/domain';
import { formatMoney, formatNumber } from '@/lib/format';
import { consumableLevel, lowConsumables, nextCode } from '../api/stockLogic';
import { useStockActions } from '../api/useStockActions';
import { Chips, NumberField, SelectField, TextField } from '../components/fields';
import {
  CONSUMABLE_CATEGORY_LABELS,
  ConsumableLevelBadge,
  useStockLookups,
} from '../components/StockBits';

type Consumable = EntityOf<'consumables'>;
type Filter = 'all' | 'alerte';
const col = createColumnHelper<Consumable>();

export default function ConsumablesPage() {
  const items = useList('consumables', { orderBy: { field: 'name' } });
  const lookups = useStockLookups();
  const { can } = usePermissions();
  const [filter, setFilter] = useState<Filter>('all');
  const [moving, setMoving] = useState<{ item: Consumable | null } | null>(null);
  const [creating, setCreating] = useState(false);

  const low = useMemo(() => lowConsumables(items.data ?? []), [items.data]);
  const value = useMemo(
    () => (items.data ?? []).reduce((a, c) => a + Math.round(c.quantity * c.unit_cost), 0),
    [items.data],
  );
  const rows = filter === 'alerte' ? low : items.data;

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Article',
        cell: (c) => (
          <span>
            <span className="font-medium">{c.getValue()}</span>
            <span className="ml-2 text-xs text-muted-foreground">{c.row.original.code}</span>
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor((c) => CONSUMABLE_CATEGORY_LABELS[c.category], {
        id: 'category',
        header: 'Catégorie',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('quantity', {
        header: 'Quantité',
        cell: (c) => `${formatNumber(c.getValue(), 0)} ${UNIT_LABELS[c.row.original.unit]}`,
        meta: { align: 'right', mobile: 'secondary' },
      }),
      col.accessor('alert_threshold', {
        header: 'Seuil',
        cell: (c) => formatNumber(c.getValue(), 0),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor((c) => consumableLevel(c), {
        id: 'level',
        header: 'État',
        cell: (c) => <ConsumableLevelBadge item={c.row.original} />,
        meta: { mobile: 'trailing' },
      }),
      ...(can('costs.view')
        ? [
            col.accessor('unit_cost', {
              header: 'Coût unitaire',
              cell: (c) => formatMoney(c.getValue()),
              meta: { align: 'right', mobile: 'hidden' },
            }),
          ]
        : []),
      col.display({
        id: 'actions',
        header: '',
        cell: (c) =>
          can('stock.update') ? (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                setMoving({ item: c.row.original });
              }}
            >
              Entrée / sortie
            </Button>
          ) : null,
        meta: { mobile: 'hidden' },
      }),
    ],
    [can],
  );

  return (
    <div>
      <PageHeader
        title="Consommables"
        description="Colles, mastics, disques, éviers, EPI… avec seuil d'alerte."
        icon={Package}
        primaryAction={{
          label: 'Entrée / sortie',
          icon: ArrowDownToLine,
          permission: 'stock.update',
          onClick: () => setMoving({ item: null }),
        }}
        actions={
          <Can I="stock.create">
            <Button variant="outline" onClick={() => setCreating(true)}>
              <Plus /> Nouvel article
            </Button>
          </Can>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Articles" value={formatNumber(items.data?.length ?? 0)} icon={Package} loading={items.isPending} />
        <StatCard
          label="Sous le seuil"
          value={formatNumber(low.length)}
          icon={CircleAlert}
          loading={items.isPending}
          onClick={() => setFilter('alerte')}
        />
        <Can I="costs.view">
          <StatCard label="Valeur du stock" value={formatMoney(value, { compact: true })} loading={items.isPending} />
        </Can>
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={items.isPending}
        error={items.error}
        onRetry={() => void items.refetch()}
        onRowClick={can('stock.update') ? (item) => setMoving({ item }) : undefined}
        searchable
        exportFileName="consommables"
        toolbar={
          <Chips<Filter>
            ariaLabel="Filtre"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tous' },
              { value: 'alerte', label: 'À commander', count: low.length },
            ]}
          />
        }
        emptyState={
          <EmptyState
            icon={Package}
            title={filter === 'alerte' ? 'Aucun article sous le seuil' : 'Aucun consommable'}
            description={filter === 'alerte' ? 'Tout est approvisionné.' : undefined}
          />
        }
      />
      <MovementDialog
        open={moving !== null}
        item={moving?.item ?? null}
        items={items.data ?? []}
        onOpenChange={(o) => !o && setMoving(null)}
      />
      <ConsumableDialog open={creating} onOpenChange={setCreating} existing={items.data ?? []} locations={lookups.locations} />
    </div>
  );
}

function MovementDialog({
  open,
  item,
  items,
  onOpenChange,
}: {
  open: boolean;
  item: Consumable | null;
  items: Consumable[];
  onOpenChange: (v: boolean) => void;
}) {
  const { run } = useStockActions();
  const { can } = usePermissions();
  const [id, setId] = useState<string | null>(null);
  const [type, setType] = useState<'entree' | 'sortie'>('sortie');
  const [qty, setQty] = useState<number | null>(1);
  const [cost, setCost] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setId(item?.id ?? null);
      setQty(1);
      setCost(null);
      setNotes('');
      setType('sortie');
    }
  }, [open, item]);

  const current = items.find((c) => c.id === id);
  const save = async () => {
    if (!current || !qty || qty <= 0) return;
    setSaving(true);
    try {
      const updated = await run((a) =>
        a.consumableMovement(current, type, qty, notes.trim() || null, type === 'entree' && cost ? cost : undefined),
      );
      notify.success(
        type === 'entree' ? 'Entrée enregistrée' : 'Sortie enregistrée',
        `${updated.name} : ${formatNumber(updated.quantity)} ${UNIT_LABELS[updated.unit]} en stock.`,
      );
      onOpenChange(false);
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
          <DialogTitle>Entrée / sortie de consommable</DialogTitle>
          <DialogDescription>
            {current
              ? `En stock : ${formatNumber(current.quantity)} ${UNIT_LABELS[current.unit]} (seuil ${formatNumber(current.alert_threshold)})`
              : 'Choisissez un article.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="xl"
            variant={type === 'sortie' ? 'secondary' : 'outline'}
            aria-pressed={type === 'sortie'}
            onClick={() => setType('sortie')}
            className={type === 'sortie' ? 'border border-primary text-primary-ink' : ''}
          >
            <ArrowUpFromLine /> Sortie
          </Button>
          <Button
            size="xl"
            variant={type === 'entree' ? 'secondary' : 'outline'}
            aria-pressed={type === 'entree'}
            onClick={() => setType('entree')}
            className={type === 'entree' ? 'border border-primary text-primary-ink' : ''}
          >
            <ArrowDownToLine /> Entrée
          </Button>
        </div>
        <SelectField
          label="Article"
          required
          value={id}
          onChange={setId}
          options={items.map((c) => ({ value: c.id, label: c.name, hint: c.code }))}
        />
        <NumberField
          label="Quantité"
          required
          unit={current ? UNIT_LABELS[current.unit] : undefined}
          value={qty}
          onChange={setQty}
        />
        {type === 'entree' && can('costs.view') && (
          <NumberField
            label="Coût unitaire d'achat"
            unit="FCFA"
            value={cost}
            onChange={setCost}
            hint="Optionnel : met à jour le CMUP de l'article."
          />
        )}
        <TextField label="Motif" value={notes} onChange={setNotes} placeholder="Ex. chantier PRJ-2026-041" />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={!current || !qty} loading={saving} onClick={() => void save()}>
            Valider
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConsumableDialog({
  open,
  onOpenChange,
  existing,
  locations,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  existing: Consumable[];
  locations: EntityOf<'warehouses_locations'>[];
}) {
  const create = useCreate('consumables', ['stock_movements']);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Consumable['category']>('colle');
  const [unit, setUnit] = useState<Unit>('u');
  const [threshold, setThreshold] = useState<number | null>(5);
  const [cost, setCost] = useState<number | null>(null);
  const save = async () => {
    if (name.trim().length < 2) return;
    try {
      const depot = locations.find((l) => l.type === 'depot');
      const c = await create.mutateAsync({
        code: nextCode(existing.map((x) => x.code), 'CON', 3),
        name: name.trim(),
        category,
        unit,
        quantity: 0,
        alert_threshold: threshold ?? 0,
        unit_cost: Math.round(cost ?? 0),
        location_id: depot?.id ?? null,
      });
      notify.success(`Article ${c.name} créé`, 'Enregistrez maintenant une entrée de stock.');
      onOpenChange(false);
      setName('');
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouvel article</DialogTitle>
          <DialogDescription>Le stock démarre à zéro.</DialogDescription>
        </DialogHeader>
        <TextField label="Désignation" required autoFocus value={name} onChange={setName} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label="Catégorie"
            value={category}
            onChange={(v) => v && setCategory(v as Consumable['category'])}
            options={CONSUMABLE_CATEGORIES.map((c) => ({ value: c, label: CONSUMABLE_CATEGORY_LABELS[c] }))}
          />
          <SelectField
            label="Unité"
            value={unit}
            onChange={(v) => v && setUnit(v as Unit)}
            options={UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
          />
          <NumberField label="Seuil d'alerte" value={threshold} onChange={setThreshold} />
          <Can I="costs.view">
            <NumberField label="Coût unitaire" unit="FCFA" value={cost} onChange={setCost} />
          </Can>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={name.trim().length < 2} loading={create.isPending} onClick={() => void save()}>
            Créer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
