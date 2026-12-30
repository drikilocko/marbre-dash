import { useEffect, useState } from 'react';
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
import { MATERIAL_FAMILIES, MATERIAL_FAMILY_LABELS, type EntityOf } from '@/domain';
import { useUiStore } from '@/stores/ui';
import { NumberField, TextField } from './fields';
import { Rating } from './PurchaseBits';

type Supplier = EntityOf<'suppliers'>;

interface Draft {
  name: string;
  country: string;
  city: string;
  phone: string;
  email: string;
  contact_name: string;
  nif: string;
  lead_time_days: number | null;
  payment_terms_days: number | null;
  rating: number;
  categories: string[];
  notes: string;
}

const toDraft = (s?: Supplier | null): Draft => ({
  name: s?.name ?? '',
  country: s?.country ?? 'Togo',
  city: s?.city ?? '',
  phone: s?.phone ?? '',
  email: s?.email ?? '',
  contact_name: s?.contact_name ?? '',
  nif: s?.nif ?? '',
  lead_time_days: s?.lead_time_days ?? 30,
  payment_terms_days: s?.payment_terms_days ?? 30,
  rating: s?.rating ?? 3,
  categories: s?.categories ?? [],
  notes: s?.notes ?? '',
});

function nextSupplierCode(codes: string[]): string {
  const max = codes.reduce((m, c) => Math.max(m, Number(/^FRN-(\d+)$/.exec(c)?.[1] ?? 0)), 0);
  return `FRN-${String(max + 1).padStart(3, '0')}`;
}

export function SupplierFormDialog({
  open,
  onOpenChange,
  supplier,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  supplier?: Supplier | null;
}) {
  const expert = useUiStore((s) => s.expertMode);
  const all = useList('suppliers', { includeDeleted: true }, { enabled: open });
  const create = useCreate('suppliers');
  const update = useUpdate('suppliers');
  const [draft, setDraft] = useState<Draft>(() => toDraft(supplier));
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    if (open) {
      setDraft(toDraft(supplier));
      setErrors({});
    }
  }, [open, supplier]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (draft.name.trim().length < 2) e.name = 'Nom requis.';
    if (!draft.country.trim()) e.country = 'Pays requis.';
    if (draft.email.trim() && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) e.email = 'E-mail invalide.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const payload = {
      name: draft.name.trim(),
      country: draft.country.trim(),
      city: draft.city.trim() || null,
      phone: draft.phone.trim() || null,
      email: draft.email.trim() || null,
      contact_name: draft.contact_name.trim() || null,
      nif: draft.nif.trim() || null,
      lead_time_days: Math.round(draft.lead_time_days ?? 30),
      payment_terms_days: Math.round(draft.payment_terms_days ?? 30),
      rating: draft.rating,
      categories: draft.categories,
      notes: draft.notes.trim() || null,
    };
    try {
      if (supplier) {
        await update.mutateAsync({ id: supplier.id, patch: payload });
        notify.success('Fournisseur mis à jour');
      } else {
        const code = nextSupplierCode((all.data ?? []).map((s) => s.code));
        await create.mutateAsync({ ...payload, code });
        notify.success(`Fournisseur ${payload.name} créé`, code);
      }
      onOpenChange(false);
    } catch (err) {
      notify.error(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>{supplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}</DialogTitle>
          <DialogDescription>Coordonnées, délais et conditions de paiement.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Raison sociale" required autoFocus value={draft.name} error={errors.name} onChange={(v) => set('name', v)} className="sm:col-span-2" />
          <TextField label="Pays" required value={draft.country} error={errors.country} onChange={(v) => set('country', v)} />
          <TextField label="Téléphone" value={draft.phone} onChange={(v) => set('phone', v)} />
          <NumberField label="Délai de livraison" unit="jours" value={draft.lead_time_days} onChange={(v) => set('lead_time_days', v)} />
          <NumberField label="Paiement à" unit="jours" value={draft.payment_terms_days} onChange={(v) => set('payment_terms_days', v)} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Évaluation</span>
          <Rating value={draft.rating} onChange={(v) => set('rating', v)} />
        </div>
        {more || expert ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Ville" value={draft.city} onChange={(v) => set('city', v)} />
            <TextField label="Contact" value={draft.contact_name} onChange={(v) => set('contact_name', v)} />
            <TextField label="E-mail" value={draft.email} error={errors.email} onChange={(v) => set('email', v)} />
            <TextField label="NIF" value={draft.nif} onChange={(v) => set('nif', v)} />
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">Familles fournies</span>
              <div className="flex flex-wrap gap-2">
                {MATERIAL_FAMILIES.map((f) => {
                  const on = draft.categories.includes(f);
                  return (
                    <Button
                      key={f}
                      type="button"
                      size="sm"
                      variant={on ? 'secondary' : 'outline'}
                      aria-pressed={on}
                      onClick={() =>
                        set('categories', on ? draft.categories.filter((c) => c !== f) : [...draft.categories, f])
                      }
                    >
                      {MATERIAL_FAMILY_LABELS[f]}
                    </Button>
                  );
                })}
              </div>
            </div>
            <TextField label="Notes" value={draft.notes} onChange={(v) => set('notes', v)} className="sm:col-span-2" />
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
