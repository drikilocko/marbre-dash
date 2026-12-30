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
import type { EntityOf } from '@/domain';
import { todayIso } from '@/lib/format';
import { useProductionActions } from '../api/useProductionActions';
import { Chips, NumberField, SelectField, TextField } from './fields';

type Machine = EntityOf<'machines'>;
type Maintenance = EntityOf<'maintenance'>;

function addDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Planifier une maintenance préventive ou signaler une panne. */
export function PlanMaintenanceDialog({
  open,
  onOpenChange,
  machines,
  machine,
  mode = 'preventive',
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  machines: Machine[];
  machine?: Machine | null;
  mode?: 'preventive' | 'panne';
}) {
  const { run } = useProductionActions();
  const [machineId, setMachineId] = useState<string | null>(machine?.id ?? null);
  const [kind, setKind] = useState<'preventive' | 'panne'>(mode);
  const [date, setDate] = useState(addDays(todayIso(), 7));
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setMachineId(machine?.id ?? null);
      setKind(mode);
      setDate(addDays(todayIso(), 7));
      setDescription(mode === 'preventive' ? 'Maintenance préventive' : '');
    }
  }, [open, machine, mode]);
  const target = machines.find((m) => m.id === machineId);
  const save = async () => {
    if (!target || description.trim().length < 3) return;
    setSaving(true);
    try {
      if (kind === 'panne') await run((a) => a.reportBreakdown(target, description.trim()));
      else await run((a) => a.planMaintenance(target, { scheduled_date: date, description: description.trim() }));
      notify.success(kind === 'panne' ? 'Panne signalée' : 'Maintenance planifiée', target.name);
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
          <DialogTitle>{kind === 'panne' ? 'Signaler une panne' : 'Planifier une maintenance'}</DialogTitle>
          <DialogDescription>
            {kind === 'panne' ? 'La machine passe « en panne » jusqu’à la remise en service.' : 'Elle apparaîtra dans les alertes à l’approche de la date.'}
          </DialogDescription>
        </DialogHeader>
        <Chips
          ariaLabel="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'preventive', label: 'Préventive' },
            { value: 'panne', label: 'Panne' },
          ]}
        />
        {!machine && (
          <SelectField
            label="Machine"
            required
            value={machineId}
            onChange={setMachineId}
            options={machines.map((m) => ({ value: m.id, label: m.name, hint: m.code }))}
          />
        )}
        {kind === 'preventive' && <TextField label="Date prévue" value={date} onChange={setDate} hint="AAAA-MM-JJ" />}
        <TextField
          label={kind === 'panne' ? 'Que se passe-t-il ?' : 'Intervention'}
          required
          value={description}
          onChange={setDescription}
          placeholder={kind === 'panne' ? 'Ex. disque bloqué, bruit anormal' : 'Vidange, graissage…'}
        />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            size="lg"
            variant={kind === 'panne' ? 'danger' : 'primary'}
            disabled={!target || description.trim().length < 3}
            loading={saving}
            onClick={() => void save()}
          >
            {kind === 'panne' ? 'Signaler' : 'Planifier'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Clôture d'une intervention (coût, immobilisation) ; une préventive replanifie la suivante. */
export function CompleteMaintenanceDialog({
  item,
  onOpenChange,
}: {
  item: Maintenance | null;
  onOpenChange: (v: boolean) => void;
}) {
  const { run } = useProductionActions();
  const canSeeCosts = usePermission('costs.view');
  const [cost, setCost] = useState<number | null>(0);
  const [downtime, setDowntime] = useState<number | null>(2);
  const [technician, setTechnician] = useState('');
  const [intervalDays, setIntervalDays] = useState<string>('90');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (item) {
      setCost(item.cost || 0);
      setDowntime(item.downtime_hours || 2);
      setTechnician(item.technician ?? 'Technicien interne');
    }
  }, [item]);
  const save = async () => {
    if (!item) return;
    setSaving(true);
    try {
      await run((a) =>
        a.completeMaintenance(item, {
          cost: cost ?? 0,
          downtime_hours: downtime ?? 0,
          technician: technician.trim() || null,
          intervalDays: Number(intervalDays),
        }),
      );
      notify.success('Intervention clôturée', 'La machine est remise en service.');
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clôturer l'intervention</DialogTitle>
          <DialogDescription>{item?.description}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {canSeeCosts && <NumberField label="Coût" unit="FCFA" value={cost} onChange={setCost} />}
          <NumberField label="Immobilisation" unit="h" value={downtime} onChange={setDowntime} />
        </div>
        <TextField label="Intervenant" value={technician} onChange={setTechnician} />
        {item?.type === 'preventive' && (
          <SelectField
            label="Prochaine préventive dans"
            value={intervalDays}
            onChange={(v) => v && setIntervalDays(v)}
            options={[30, 60, 90, 180].map((d) => ({ value: String(d), label: `${d} jours` }))}
          />
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" loading={saving} onClick={() => void save()}>
            Clôturer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
