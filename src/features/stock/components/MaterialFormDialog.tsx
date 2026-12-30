import { useEffect, useState } from 'react';
import { usePermission } from '@/auth';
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
import { useCreate, useList, useUpdate } from '@/data/hooks';
import {
  FINISHES,
  FINISH_LABELS,
  MATERIAL_FAMILIES,
  MATERIAL_FAMILY_LABELS,
  type EntityOf,
  type Finish,
} from '@/domain';
import { useUiStore } from '@/stores/ui';
import { nextCode } from '../api/stockLogic';
import { NumberField, SelectField, TextField } from './fields';

type Material = EntityOf<'materials'>;

interface Draft {
  name: string;
  family: Material['family'];
  origin: string;
  color: string;
  sale_price_m2: number | null;
  purchase_price_m2: number | null;
  min_stock_m2: number | null;
  thicknesses: string;
  finishes: Finish[];
  photo_url: string;
}

const toDraft = (m?: Material | null): Draft => ({
  name: m?.name ?? '',
  family: m?.family ?? 'marbre',
  origin: m?.origin ?? '',
  color: m?.color ?? '',
  sale_price_m2: m?.sale_price_m2 ?? null,
  purchase_price_m2: m?.purchase_price_m2 ?? null,
  min_stock_m2: m?.min_stock_m2 ?? 10,
  thicknesses: (m?.thicknesses_mm ?? [20, 30]).map((t) => t / 10).join(', '),
  finishes: m?.finishes ?? ['poli'],
  photo_url: m?.photo_url ?? '',
});

/** Création / modification d'une matière. Prix d'achat visible seulement avec `costs.view`. */
export function MaterialFormDialog({
  open,
  onOpenChange,
  material,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  material?: Material | null;
}) {
  const canSeeCosts = usePermission('costs.view');
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(material));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const all = useList('materials', { includeDeleted: true });
  const create = useCreate('materials');
  const update = useUpdate('materials');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    if (open) {
      setDraft(toDraft(material));
      setErrors({});
    }
  }, [open, material]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (draft.name.trim().length < 2) e.name = 'Nom trop court.';
    if (!draft.origin.trim()) e.origin = "Indiquez l'origine.";
    if (draft.sale_price_m2 === null || draft.sale_price_m2 < 0) e.sale = 'Prix de vente requis.';
    const thicknesses = draft.thicknesses
      .split(/[,;\s]+/)
      .map((t) => Math.round(Number(t.replace(',', '.')) * 10))
      .filter((t) => Number.isFinite(t) && t > 0);
    if (!thicknesses.length) e.thicknesses = 'Au moins une épaisseur (en cm).';
    setErrors(e);
    if (Object.keys(e).length) return;
    const purchase = draft.purchase_price_m2 ?? material?.purchase_price_m2 ?? 0;
    const payload = {
      name: draft.name.trim(),
      family: draft.family,
      origin: draft.origin.trim(),
      color: draft.color.trim() || null,
      sale_price_m2: Math.round(draft.sale_price_m2 ?? 0),
      purchase_price_m2: Math.round(purchase),
      min_stock_m2: draft.min_stock_m2 ?? 0,
      thicknesses_mm: thicknesses,
      finishes: draft.finishes.length ? draft.finishes : (['poli'] as Finish[]),
      photo_url: draft.photo_url.trim() || null,
    };
    try {
      if (material) {
        await update.mutateAsync({ id: material.id, patch: payload });
        notify.success('Matière mise à jour');
      } else {
        const code = nextCode((all.data ?? []).map((m) => m.code), 'MAT', 3);
        await create.mutateAsync({ ...payload, code, cmup_m2: Math.round(purchase) });
        notify.success(`Matière ${payload.name} créée`, code);
      }
      onOpenChange(false);
    } catch (err) {
      notify.error(err);
    }
  };

  const showMore = more || expert;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>{material ? 'Modifier la matière' : 'Nouvelle matière'}</DialogTitle>
          <DialogDescription>Nom commercial, famille, origine et prix au m².</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Nom commercial"
            required
            autoFocus
            value={draft.name}
            error={errors.name}
            placeholder="Ex. Calacatta Oro"
            onChange={(v) => set('name', v)}
            className="sm:col-span-2"
          />
          <SelectField
            label="Famille"
            value={draft.family}
            onChange={(v) => v && set('family', v as Material['family'])}
            options={MATERIAL_FAMILIES.map((f) => ({ value: f, label: MATERIAL_FAMILY_LABELS[f] }))}
          />
          <TextField
            label="Origine"
            required
            value={draft.origin}
            error={errors.origin}
            placeholder="Ex. Italie"
            onChange={(v) => set('origin', v)}
          />
          <NumberField
            label="Prix de vente au m²"
            unit="FCFA"
            required
            value={draft.sale_price_m2}
            error={errors.sale}
            onChange={(v) => set('sale_price_m2', v)}
          />
          {canSeeCosts && (
            <NumberField
              label="Prix d'achat au m²"
              unit="FCFA"
              value={draft.purchase_price_m2}
              onChange={(v) => set('purchase_price_m2', v)}
            />
          )}
        </div>
        {showMore ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Épaisseurs (cm)"
              value={draft.thicknesses}
              error={errors.thicknesses}
              hint="Séparées par des virgules : 2, 3"
              onChange={(v) => set('thicknesses', v)}
            />
            <NumberField
              label="Stock minimum"
              unit="m²"
              value={draft.min_stock_m2}
              onChange={(v) => set('min_stock_m2', v)}
            />
            <TextField
              label="Couleur / aspect"
              value={draft.color}
              placeholder="Blanc veiné or"
              onChange={(v) => set('color', v)}
            />
            <TextField
              label="Photo (adresse)"
              value={draft.photo_url}
              placeholder="https://…"
              onChange={(v) => set('photo_url', v)}
            />
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">Finitions</span>
              <div className="flex flex-wrap gap-2">
                {FINISHES.map((f) => {
                  const on = draft.finishes.includes(f);
                  return (
                    <Button
                      key={f}
                      type="button"
                      size="sm"
                      variant={on ? 'secondary' : 'outline'}
                      aria-pressed={on}
                      onClick={() =>
                        set(
                          'finishes',
                          on ? draft.finishes.filter((x) => x !== f) : [...draft.finishes, f],
                        )
                      }
                    >
                      {FINISH_LABELS[f]}
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <Button variant="link" className="self-start" onClick={() => setMore(true)}>
            Plus d'options
          </Button>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" onClick={() => void save()} loading={create.isPending || update.isPending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
