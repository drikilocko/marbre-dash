import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { queryKeys, useDataSource, type DataSource } from '@/data';
import type { EntityName, EntityOf, InputOf } from '@/domain';
import { computeCmup, IN_STOCK_SLAB_STATUSES, nextCode, slabArea } from './stockLogic';

type Slab = EntityOf<'slabs'>;
type Consumable = EntityOf<'consumables'>;
type MovementType = EntityOf<'stock_movements'>['type'];

const now = () => new Date().toISOString();

/** Opérations métier multi-tables du stock (toutes tracées par un mouvement). */
export function createStockActions(ds: DataSource) {
  const movement = (input: Omit<InputOf<'stock_movements'>, 'moved_at'> & { moved_at?: string }) =>
    ds.repo('stock_movements').create({ moved_at: now(), ...input });

  /** Entrée / sortie / ajustement d'un consommable. `quantity` toujours positive sauf ajustement (écart signé). */
  const consumableMovement = async (
    item: Consumable,
    type: Exclude<MovementType, 'transfert'>,
    quantity: number,
    notes?: string | null,
    unitCost?: number,
  ): Promise<Consumable> => {
    const delta = type === 'entree' ? quantity : type === 'sortie' ? -quantity : quantity;
    const newQty = Math.round((item.quantity + delta) * 1000) / 1000;
    if (newQty < 0) throw new Error(`Stock insuffisant : il reste ${item.quantity} ${item.unit}.`);
    const patch: Partial<InputOf<'consumables'>> = { quantity: newQty };
    if (type === 'entree' && unitCost !== undefined && unitCost > 0)
      patch.unit_cost = computeCmup(item.quantity, item.unit_cost, quantity, unitCost);
    const updated = await ds.repo('consumables').update(item.id, patch);
    await movement({
      type,
      item_type: 'consumable',
      item_id: item.id,
      quantity: delta,
      unit: item.unit,
      unit_cost: unitCost ?? item.unit_cost,
      from_location_id: type === 'sortie' ? item.location_id : null,
      to_location_id: type === 'entree' ? item.location_id : null,
      reference: item.code,
      notes: notes ?? null,
    });
    return updated;
  };

  const api = {
    /** Réserve une tranche disponible pour un projet. */
    async reserveSlab(slab: Slab, projectId: string) {
      if (slab.status !== 'disponible')
        throw new Error('Seule une tranche disponible peut être réservée.');
      return ds.repo('slabs').update(slab.id, { status: 'reservee', reserved_project_id: projectId });
    },

    /** Libère une tranche réservée (ou en découpe annulée) : elle redevient disponible. */
    async releaseSlab(slab: Slab) {
      return ds.repo('slabs').update(slab.id, { status: 'disponible', reserved_project_id: null });
    },

    async startCutting(slab: Slab) {
      return ds.repo('slabs').update(slab.id, { status: 'en_decoupe' });
    },

    /** Vente / consommation d'une tranche : sortie de stock valorisée au coût de la tranche. */
    async sellSlab(slab: Slab, reference?: string | null) {
      const updated = await ds
        .repo('slabs')
        .update(slab.id, { status: 'vendue', location_id: null });
      await movement({
        type: 'sortie',
        item_type: 'slab',
        item_id: slab.id,
        material_id: slab.material_id,
        quantity: slab.area_m2,
        unit: 'm2',
        unit_cost: slab.area_m2 > 0 ? Math.round(slab.unit_cost / slab.area_m2) : 0,
        from_location_id: slab.location_id,
        project_id: slab.reserved_project_id,
        reference: reference ?? slab.code,
      });
      return updated;
    },

    /** Transfert vers un autre chevalet / rack. */
    async moveSlab(slab: Slab, toLocationId: string) {
      const updated = await ds.repo('slabs').update(slab.id, { location_id: toLocationId });
      await movement({
        type: 'transfert',
        item_type: 'slab',
        item_id: slab.id,
        material_id: slab.material_id,
        quantity: slab.area_m2,
        unit: 'm2',
        from_location_id: slab.location_id,
        to_location_id: toLocationId,
        reference: slab.code,
      });
      return updated;
    },

    /**
     * Entrée manuelle d'une tranche : code automatique, m² calculés, mouvement d'entrée
     * et recalcul du CMUP de la matière.
     */
    async createSlab(
      input: Omit<InputOf<'slabs'>, 'code' | 'area_m2'> & { code?: string; unit_cost_m2: number },
    ) {
      const { unit_cost_m2, ...rest } = input;
      const all = await ds.repo('slabs').list({ includeDeleted: true });
      const code = rest.code?.trim() || nextCode(all.map((s) => s.code), 'TR', 5);
      const area = slabArea(rest.length_mm, rest.width_mm);
      const material = await ds.repo('materials').getOrThrow(rest.material_id);
      const stockArea = all
        .filter(
          (s) =>
            !s.deleted_at &&
            s.material_id === material.id &&
            IN_STOCK_SLAB_STATUSES.includes(s.status),
        )
        .reduce((sum, s) => sum + s.area_m2, 0);
      const slab = await ds.repo('slabs').create({
        ...rest,
        code,
        area_m2: area,
        unit_cost: Math.round(area * unit_cost_m2),
      });
      await movement({
        type: 'entree',
        item_type: 'slab',
        item_id: slab.id,
        material_id: material.id,
        quantity: area,
        unit: 'm2',
        unit_cost: unit_cost_m2,
        to_location_id: slab.location_id,
        reference: code,
      });
      await ds.repo('materials').update(material.id, {
        cmup_m2: computeCmup(stockArea, material.cmup_m2, area, unit_cost_m2),
      });
      return slab;
    },

    consumableMovement,

    async moveConsumable(item: Consumable, toLocationId: string) {
      const updated = await ds.repo('consumables').update(item.id, { location_id: toLocationId });
      await movement({
        type: 'transfert',
        item_type: 'consumable',
        item_id: item.id,
        quantity: item.quantity,
        unit: item.unit,
        from_location_id: item.location_id,
        to_location_id: toLocationId,
        reference: item.code,
      });
      return updated;
    },

    /** Inventaire des consommables : écarts compté − théorique enregistrés en ajustements. */
    async consumableInventory(counts: { item: Consumable; counted: number }[]) {
      let adjusted = 0;
      for (const { item, counted } of counts) {
        const delta = Math.round((counted - item.quantity) * 1000) / 1000;
        if (delta === 0) continue;
        await consumableMovement(item, 'ajustement', delta, 'Inventaire');
        adjusted++;
      }
      return adjusted;
    },

    /** Inventaire d'un emplacement : les tranches absentes sont sorties de l'emplacement (ajustement). */
    async slabLocationInventory(locationId: string, expected: Slab[], presentIds: Set<string>) {
      const missing = expected.filter((s) => !presentIds.has(s.id));
      for (const s of missing) {
        await ds.repo('slabs').update(s.id, { location_id: null });
        await movement({
          type: 'ajustement',
          item_type: 'slab',
          item_id: s.id,
          material_id: s.material_id,
          quantity: 0,
          unit: 'm2',
          from_location_id: locationId,
          reference: s.code,
          notes: "Absente à l'inventaire de l'emplacement",
        });
      }
      return missing.length;
    },

    async createOffcut(input: Omit<InputOf<'offcuts'>, 'code' | 'area_m2'>) {
      const all = await ds.repo('offcuts').list({ includeDeleted: true });
      const code = nextCode(all.map((o) => o.code), 'CH', 4);
      const offcut = await ds
        .repo('offcuts')
        .create({ ...input, code, area_m2: slabArea(input.length_mm, input.width_mm) });
      await movement({
        type: 'entree',
        item_type: 'offcut',
        item_id: offcut.id,
        material_id: offcut.material_id,
        quantity: offcut.area_m2,
        unit: 'm2',
        to_location_id: offcut.location_id,
        reference: code,
      });
      return offcut;
    },
  };
  return api;
}

export type StockActions = ReturnType<typeof createStockActions>;

const TOUCHED: EntityName[] = ['slabs', 'offcuts', 'consumables', 'stock_movements', 'materials'];

/** Hook : actions du stock + rafraîchissement automatique des listes concernées. */
export function useStockActions() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const actions = useMemo(() => createStockActions(ds), [ds]);
  const refresh = useCallback(
    () =>
      Promise.all(TOUCHED.map((e) => qc.invalidateQueries({ queryKey: queryKeys.all(e) }))),
    [qc],
  );
  /** Exécute une action puis rafraîchit le cache. */
  const run = useCallback(
    async <T>(fn: (a: StockActions) => Promise<T>): Promise<T> => {
      try {
        return await fn(actions);
      } finally {
        await refresh();
      }
    },
    [actions, refresh],
  );
  return { actions, run, refresh };
}
