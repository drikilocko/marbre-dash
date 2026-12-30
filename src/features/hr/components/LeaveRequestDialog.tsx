import { Send } from 'lucide-react';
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
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCreate, useList } from '@/data/hooks';
import { LEAVE_TYPES, type Leave } from '@/domain';
import { todayIso } from '@/lib/format';
import { useHrSettings } from '../hooks/useHr';
import { addDays } from '../lib/attendance';
import { LEAVE_TYPE_LABELS } from '../lib/labels';
import {
  checkLeaveRequest,
  consumesBalance,
  countLeaveDays,
  formatDays,
  leaveBalance,
} from '../lib/leave';
import { EmployeeSelect } from './EmployeeSelect';

/** Demande de congé en une étape : employé, type, dates (jours calculés automatiquement). */
export function LeaveRequestDialog({
  open,
  onOpenChange,
  employeeId: fixedEmployee,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeId?: string;
}) {
  const { holidays, leaves: leaveSettings } = useHrSettings();
  const [employeeId, setEmployeeId] = useState<string | null>(fixedEmployee ?? null);
  const [type, setType] = useState<Leave['type']>('annuel');
  const [start, setStart] = useState(addDays(todayIso(), 1));
  const [end, setEnd] = useState(addDays(todayIso(), 1));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const create = useCreate('leaves');

  useEffect(() => {
    if (open) {
      setEmployeeId(fixedEmployee ?? null);
      setType('annuel');
      setStart(addDays(todayIso(), 1));
      setEnd(addDays(todayIso(), 1));
      setReason('');
      setErrors([]);
    }
  }, [open, fixedEmployee]);

  const year = Number(start.slice(0, 4));
  const balances = useList(
    'leave_balances',
    { where: { employee_id: employeeId ?? '', year } },
    { enabled: Boolean(employeeId) },
  );
  const existing = useList(
    'leaves',
    { where: { employee_id: employeeId ?? '' } },
    { enabled: Boolean(employeeId) },
  );
  const pending = (existing.data ?? [])
    .filter((l) => l.status === 'en_attente' && consumesBalance(l.type))
    .reduce((s, l) => s + l.days, 0);
  const balance = leaveBalance(balances.data?.[0], pending, leaveSettings.annual_days);
  const days = useMemo(
    () => countLeaveDays(start, end, holidays, leaveSettings),
    [start, end, holidays, leaveSettings],
  );

  const submit = async () => {
    if (!employeeId) return setErrors(['Choisissez un employé.']);
    const errs = checkLeaveRequest(
      { type, start_date: start, end_date: end, days },
      balance.projected,
      existing.data ?? [],
    );
    setErrors(errs);
    if (errs.length) return;
    try {
      await create.mutateAsync({
        employee_id: employeeId,
        type,
        start_date: start,
        end_date: end,
        days,
        reason: reason.trim() || null,
        status: 'en_attente',
      });
      notify.success('Demande envoyée', `${formatDays(days)} · en attente de validation`);
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Demande de congé</DialogTitle>
          <DialogDescription>
            Les dimanches et jours fériés ne sont pas décomptés.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {!fixedEmployee && (
            <FormField label="Employé" required className="sm:col-span-2">
              <EmployeeSelect value={employeeId} onChange={setEmployeeId} />
            </FormField>
          )}
          <FormField label="Type" required className="sm:col-span-2">
            <Select value={type} onValueChange={(v) => setType(v as Leave['type'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAVE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {LEAVE_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Du" required>
            <Input
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value > end) setEnd(e.target.value);
              }}
            />
          </FormField>
          <FormField label="Au" required>
            <Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3 rounded-control border border-border p-3 text-sm sm:col-span-2">
            <div>
              <p className="text-muted-foreground">Jours décomptés</p>
              <p className="num font-display text-xl font-semibold">{formatDays(days)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">
                Solde {consumesBalance(type) ? 'disponible' : '(non utilisé)'}
              </p>
              <p className="num font-display text-xl font-semibold">
                {employeeId ? formatDays(balance.projected) : '—'}
              </p>
            </div>
          </div>
          <FormField label="Motif" className="sm:col-span-2">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          {errors.length > 0 && (
            <ul role="alert" className="space-y-1 text-sm text-danger sm:col-span-2">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" loading={create.isPending} onClick={() => void submit()}>
            <Send /> Envoyer la demande
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
