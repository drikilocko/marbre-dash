import { useEffect, useState } from 'react';
import { usePermission } from '@/auth';
import { FormWizard, notify } from '@/components/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { formatM2, todayIso } from '@/lib/format';
import { useProductionActions } from '../api/useProductionActions';
import { Chips, NumberField, SelectField, TextField } from './fields';
import { NC_TYPE_LABELS, useProductionLookups } from './ProductionBits';

type NcType = EntityOf<'non_conformities'>['type'];

/** Déclaration d'une non-conformité ou d'une casse (la tranche cassée passe au rebut). */
export function NonConformityDialog({
  open,
  onOpenChange,
  workOrderId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  workOrderId?: string | null;
}) {
  const lookups = useProductionLookups();
  const canSeeCosts = usePermission('costs.view');
  const workOrders = useList('work_orders', { orderBy: { field: 'number', direction: 'desc' } }, { enabled: open });
  const slabs = useList('slabs', { where: { status: ['disponible', 'reservee', 'en_decoupe'] } }, { enabled: open });
  const { run } = useProductionActions();
  const [type, setType] = useState<NcType>('casse');
  const [description, setDescription] = useState('');
  const [woId, setWoId] = useState<string | null>(workOrderId ?? null);
  const [slabCode, setSlabCode] = useState('');
  const [cost, setCost] = useState<number | null>(null);
  const [responsible, setResponsible] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setWoId(workOrderId ?? null);
      setDescription('');
      setSlabCode('');
      setCost(null);
      setError(undefined);
    }
  }, [open, workOrderId]);

  const slab = (slabs.data ?? []).find((s) => s.code.toUpperCase() === slabCode.trim().toUpperCase());
  const material = useList('materials', { where: { id: slab?.material_id ?? '' } }, { enabled: Boolean(slab) });
  const suggestedCost = slab ? slab.unit_cost : null;

  const submit = async () => {
    setSaving(true);
    try {
      await run((a) =>
        a.declareNonConformity({
          type,
          description: description.trim(),
          work_order_id: woId,
          slab_id: slab?.id ?? null,
          cost: Math.round(cost ?? suggestedCost ?? 0),
          detected_at: todayIso(),
          responsible_id: responsible,
        }),
      );
      notify.success(
        'Non-conformité enregistrée',
        type === 'casse' && slab ? `La tranche ${slab.code} passe au rebut.` : undefined,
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
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>Déclarer une non-conformité</DialogTitle>
          <DialogDescription>Casse, défaut matière, erreur de cote… avec son coût.</DialogDescription>
        </DialogHeader>
        <FormWizard
          submitLabel="Enregistrer"
          submitting={saving}
          onCancel={() => onOpenChange(false)}
          onSubmit={submit}
          steps={[
            {
              id: 'quoi',
              title: 'Quoi ?',
              validate: () => {
                const ok = description.trim().length >= 3;
                setError(ok ? undefined : 'Décrivez le problème.');
                return ok;
              },
              content: (
                <>
                  <Chips<NcType>
                    ariaLabel="Type"
                    value={type}
                    onChange={setType}
                    options={(Object.keys(NC_TYPE_LABELS) as NcType[]).map((t) => ({ value: t, label: NC_TYPE_LABELS[t] }))}
                    className="flex-wrap"
                  />
                  <TextField
                    label="Description"
                    required
                    autoFocus
                    value={description}
                    error={error}
                    onChange={setDescription}
                    placeholder="Ex. tranche fendue au débitage"
                  />
                </>
              ),
            },
            {
              id: 'ou',
              title: 'Où ?',
              content: (
                <>
                  <SelectField
                    label="Ordre de fabrication"
                    allowNone
                    value={woId}
                    onChange={setWoId}
                    options={(workOrders.data ?? []).map((w) => ({ value: w.id, label: w.number }))}
                  />
                  <TextField
                    label="Tranche concernée"
                    value={slabCode}
                    onChange={setSlabCode}
                    placeholder="TR-00012"
                    hint={
                      slab
                        ? `${material.data?.[0]?.name ?? ''} · ${formatM2(slab.area_m2)}${type === 'casse' ? ' — sera mise au rebut' : ''}`
                        : slabCode
                          ? 'Code introuvable dans le stock'
                          : undefined
                    }
                  />
                </>
              ),
            },
            {
              id: 'cout',
              title: 'Coût',
              content: (
                <>
                  {canSeeCosts && (
                    <NumberField
                      label="Coût de la non-conformité"
                      unit="FCFA"
                      value={cost ?? suggestedCost}
                      onChange={setCost}
                      hint={suggestedCost ? 'Pré-rempli avec le coût de la tranche.' : undefined}
                    />
                  )}
                  <SelectField
                    label="Responsable"
                    allowNone
                    value={responsible}
                    onChange={setResponsible}
                    options={lookups.employees.map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name}` }))}
                  />
                </>
              ),
            },
          ]}
        />
      </DialogContent>
    </Dialog>
  );
}
