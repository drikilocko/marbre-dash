import { PackageCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { UNIT_LABELS, type EntityOf } from '@/domain';
import { formatM2, formatNumber, mmToM2 } from '@/lib/format';
import { lineComplete, lineRemaining, type ReceptionInput } from '../api/purchaseLogic';
import { usePurchaseActions } from '../api/usePurchaseActions';
import { NumberField, SelectField } from './fields';
import { usePurchaseLookups } from './PurchaseBits';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type PoLine = EntityOf<'po_lines'>;

interface Row {
  line: PoLine;
  slab: boolean;
  count: number | null;
  length: number | null;
  width: number | null;
  thickness: number | null;
  location: string | null;
  quantity: number | null;
}

const STD_L = 3000;
const STD_W = 1800;

/**
 * Réception d'un bon de commande. Pour une matière : « N tranches de L × l » (les tranches
 * sont créées avec leur code et leur QR). Pour un consommable : la quantité reçue.
 */
export function ReceptionDialog({
  po,
  lines,
  open,
  onOpenChange,
}: {
  po: PurchaseOrder;
  lines: PoLine[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const lookups = usePurchaseLookups();
  const { run } = usePurchaseActions();
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const defaultLocation = useMemo(
    () => lookups.locations.find((l) => l.type === 'chevalet')?.id ?? null,
    [lookups.locations],
  );

  useEffect(() => {
    if (!open) return;
    setRows(
      lines
        .filter((l) => !lineComplete(l))
        .map((l) => {
          const remaining = lineRemaining(l);
          const mat = l.material_id ? lookups.materialById.get(l.material_id) : undefined;
          const slab = Boolean(l.material_id) && l.unit === 'm2';
          return {
            line: l,
            slab,
            count: slab ? Math.max(1, Math.round(remaining / mmToM2(STD_L, STD_W))) : null,
            length: STD_L,
            width: STD_W,
            thickness: mat?.thicknesses_mm[0] ?? 20,
            location: defaultLocation,
            quantity: slab ? null : remaining,
          };
        }),
    );
  }, [open, lines, lookups.materialById, defaultLocation]);

  const patch = (id: string, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.line.id === id ? { ...r, ...p } : r)));

  const qtyOf = (r: Row) =>
    r.slab ? Math.round((r.count ?? 0) * mmToM2(r.length ?? 0, r.width ?? 0) * 100) / 100 : (r.quantity ?? 0);
  const slabTotal = rows.filter((r) => r.slab).reduce((a, r) => a + (r.count ?? 0), 0);

  const save = async () => {
    const inputs: ReceptionInput[] = rows
      .filter((r) => qtyOf(r) > 0)
      .map((r) =>
        r.slab
          ? {
              po_line_id: r.line.id,
              slab_count: r.count ?? 0,
              length_mm: r.length ?? 0,
              width_mm: r.width ?? 0,
              thickness_mm: r.thickness ?? 20,
              location_id: r.location,
            }
          : { po_line_id: r.line.id, quantity: r.quantity ?? 0 },
      );
    setSaving(true);
    try {
      const { plan } = await run((a) => a.receive(po, inputs));
      notify.success(
        plan.isPartial ? 'Réception partielle enregistrée' : 'Commande entièrement reçue',
        plan.slabs.length
          ? `${plan.slabs.length} tranche(s) créée(s) : ${plan.slabs[0]!.code}${plan.slabs.length > 1 ? ` → ${plan.slabs[plan.slabs.length - 1]!.code}` : ''}`
          : 'Stock mis à jour.',
      );
      onOpenChange(false);
    } catch (e) {
      notify.error(e, 'Réception impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Réceptionner {po.number}</DialogTitle>
          <DialogDescription>
            Vérifiez ce qui est arrivé. Mettez 0 pour une ligne non livrée : la réception sera partielle.
          </DialogDescription>
        </DialogHeader>
        {rows.length === 0 && <p className="text-sm text-muted-foreground">Tout a déjà été reçu.</p>}
        <div className="flex flex-col gap-3">
          {rows.map((r) => {
            const remaining = lineRemaining(r.line);
            return (
              <div key={r.line.id} className="rounded-control border border-border p-3">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{r.line.description}</p>
                  <p className="num text-xs text-muted-foreground">
                    Reste {formatNumber(remaining, r.line.unit === 'm2' ? 2 : 0)} {UNIT_LABELS[r.line.unit]}
                  </p>
                </div>
                {r.slab ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <NumberField label="Tranches" value={r.count} onChange={(v) => patch(r.line.id, { count: v })} />
                    <NumberField label="Longueur" unit="mm" value={r.length} onChange={(v) => patch(r.line.id, { length: v })} />
                    <NumberField label="Largeur" unit="mm" value={r.width} onChange={(v) => patch(r.line.id, { width: v })} />
                    <NumberField label="Épaisseur" unit="mm" value={r.thickness} onChange={(v) => patch(r.line.id, { thickness: v })} />
                    <SelectField
                      label="Chevalet"
                      allowNone
                      value={r.location}
                      onChange={(v) => patch(r.line.id, { location: v })}
                      options={lookups.locations.map((l) => ({ value: l.id, label: l.code }))}
                    />
                    <p className="num col-span-2 text-sm text-primary-ink sm:col-span-5">
                      = {formatM2(qtyOf(r))} reçus
                    </p>
                  </div>
                ) : (
                  <NumberField
                    label="Quantité reçue"
                    unit={UNIT_LABELS[r.line.unit]}
                    value={r.quantity}
                    onChange={(v) => patch(r.line.id, { quantity: v })}
                  />
                )}
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={!rows.some((r) => qtyOf(r) > 0)} loading={saving} onClick={() => void save()}>
            <PackageCheck /> Valider la réception{slabTotal ? ` (${slabTotal} tranches)` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
