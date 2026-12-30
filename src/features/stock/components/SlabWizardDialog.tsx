import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '@/auth';
import { FormWizard, notify } from '@/components/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FINISH_LABELS, type Finish } from '@/domain';
import { formatM2, formatMoney, todayIso } from '@/lib/format';
import { slabArea } from '../api/stockLogic';
import { useStockActions } from '../api/useStockActions';
import { Chips, NumberField, SelectField, TextField } from './fields';
import { useStockLookups } from './StockBits';

const LAST_KEY = 'artech.stock.lastSlab';

interface Draft {
  material_id: string | null;
  thickness_mm: number | null;
  finish: Finish;
  length_mm: number | null;
  width_mm: number | null;
  lot: string;
  location_id: string | null;
  unit_cost_m2: number | null;
}

function lastDraft(): Partial<Draft> {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') as Partial<Draft>;
  } catch {
    return {};
  }
}

function blank(mat?: string | null): Draft {
  const last = lastDraft();
  return {
    material_id: mat ?? last.material_id ?? null,
    thickness_mm: last.thickness_mm ?? 20,
    finish: last.finish ?? 'poli',
    length_mm: last.length_mm ?? 3000,
    width_mm: last.width_mm ?? 1800,
    lot: last.lot ?? '',
    location_id: last.location_id ?? null,
    unit_cost_m2: null,
  };
}

/** Assistant « Nouvelle tranche » en 3 étapes, pré-rempli avec la dernière saisie. */
export function SlabWizardDialog({
  open,
  onOpenChange,
  materialId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  materialId?: string | null;
}) {
  const lookups = useStockLookups();
  const { run } = useStockActions();
  const navigate = useNavigate();
  const canSeeCosts = usePermission('costs.view');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Draft>(() => blank(materialId));

  useEffect(() => {
    if (open) {
      setDraft(blank(materialId));
      setErrors({});
    }
  }, [open, materialId]);

  const material = draft.material_id ? lookups.materialById.get(draft.material_id) : undefined;
  const area = slabArea(draft.length_mm ?? 0, draft.width_mm ?? 0);
  const unitCost = draft.unit_cost_m2 ?? material?.purchase_price_m2 ?? 0;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const thicknessOptions = useMemo(
    () =>
      (material?.thicknesses_mm ?? [20, 30]).map((t) => ({
        value: String(t),
        label: `${t / 10} cm`,
      })),
    [material],
  );

  const submit = async () => {
    if (!draft.material_id || !draft.length_mm || !draft.width_mm || !draft.thickness_mm) return;
    setSaving(true);
    try {
      const slab = await run((a) =>
        a.createSlab({
          material_id: draft.material_id!,
          lot: draft.lot.trim() || `L${todayIso().replace(/-/g, '').slice(2)}`,
          length_mm: Math.round(draft.length_mm!),
          width_mm: Math.round(draft.width_mm!),
          thickness_mm: Math.round(draft.thickness_mm!),
          finish: draft.finish,
          location_id: draft.location_id,
          received_at: todayIso(),
          unit_cost_m2: Math.round(unitCost),
        }),
      );
      localStorage.setItem(LAST_KEY, JSON.stringify({ ...draft, unit_cost_m2: null }));
      notify.success(`Tranche ${slab.code} enregistrée`, `${formatM2(slab.area_m2)} en stock.`);
      onOpenChange(false);
      navigate(`/stock/tranches/${slab.id}`);
    } catch (e) {
      notify.error(e, "Impossible d'enregistrer la tranche");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>Nouvelle tranche</DialogTitle>
          <DialogDescription>Le code et le QR sont créés automatiquement.</DialogDescription>
        </DialogHeader>
        <FormWizard
          submitLabel="Enregistrer la tranche"
          submitting={saving}
          onCancel={() => onOpenChange(false)}
          onSubmit={submit}
          steps={[
            {
              id: 'matiere',
              title: 'Matière',
              validate: () => {
                if (!draft.material_id) {
                  setErrors({ material_id: 'Choisissez la matière.' });
                  return false;
                }
                setErrors({});
                return true;
              },
              content: (
                <>
                  <SelectField
                    label="Matière"
                    required
                    value={draft.material_id}
                    error={errors.material_id}
                    onChange={(v) => set('material_id', v)}
                    options={lookups.materials.map((m) => ({
                      value: m.id,
                      label: m.name,
                      hint: m.code,
                    }))}
                  />
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">Épaisseur</span>
                    <Chips
                      ariaLabel="Épaisseur"
                      value={String(draft.thickness_mm ?? '')}
                      onChange={(v) => set('thickness_mm', Number(v))}
                      options={thicknessOptions}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">Finition</span>
                    <Chips
                      ariaLabel="Finition"
                      value={draft.finish}
                      onChange={(v) => set('finish', v)}
                      options={(material?.finishes ?? (['poli'] as Finish[])).map((f) => ({
                        value: f,
                        label: FINISH_LABELS[f],
                      }))}
                    />
                  </div>
                </>
              ),
            },
            {
              id: 'dimensions',
              title: 'Dimensions',
              validate: () => {
                const e: Record<string, string> = {};
                if (!draft.length_mm || draft.length_mm < 100) e.length_mm = 'Longueur invalide.';
                if (!draft.width_mm || draft.width_mm < 100) e.width_mm = 'Largeur invalide.';
                setErrors(e);
                return Object.keys(e).length === 0;
              },
              content: (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField
                      label="Longueur"
                      unit="mm"
                      required
                      value={draft.length_mm}
                      error={errors.length_mm}
                      onChange={(v) => set('length_mm', v)}
                    />
                    <NumberField
                      label="Largeur"
                      unit="mm"
                      required
                      value={draft.width_mm}
                      error={errors.width_mm}
                      onChange={(v) => set('width_mm', v)}
                    />
                  </div>
                  <div className="rounded-control border border-primary/25 bg-primary/10 p-4 text-center">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Surface</p>
                    <p className="num font-display text-3xl font-semibold text-primary-ink">
                      {formatM2(area)}
                    </p>
                  </div>
                  <TextField
                    label="Lot"
                    value={draft.lot}
                    placeholder="Ex. L4521 (automatique si vide)"
                    onChange={(v) => set('lot', v)}
                  />
                </>
              ),
            },
            {
              id: 'emplacement',
              title: 'Emplacement',
              content: (
                <>
                  <SelectField
                    label="Chevalet / rack"
                    allowNone
                    noneLabel="Non rangée"
                    value={draft.location_id}
                    onChange={(v) => set('location_id', v)}
                    options={lookups.locations
                      .filter((l) => l.type === 'chevalet' || l.type === 'rack' || l.type === 'zone')
                      .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
                  />
                  {canSeeCosts && (
                    <NumberField
                      label="Coût d'achat au m²"
                      unit="FCFA"
                      value={draft.unit_cost_m2 ?? material?.purchase_price_m2 ?? null}
                      onChange={(v) => set('unit_cost_m2', v)}
                      hint={`Valeur de la tranche : ${formatMoney(Math.round(area * unitCost))} — le CMUP de la matière est recalculé.`}
                    />
                  )}
                </>
              ),
            },
          ]}
        />
      </DialogContent>
    </Dialog>
  );
}
