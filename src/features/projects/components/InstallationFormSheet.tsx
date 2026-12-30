import { zodResolver } from '@hookform/resolvers/zod';
import { TriangleAlert, Save } from 'lucide-react';
import { useEffect, useId, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useCreate, useList, useUpdate } from '@/data/hooks';
import type { Installation } from '@/domain';
import { cn } from '@/lib/cn';
import { todayIso } from '@/lib/format';
import { findBookingConflicts, OPEN_PROJECT_STATUSES } from '../api/planning';
import { employeeName, useLookups, useVehicles } from '../hooks/useLookups';
import {
  installationFormSchema,
  type InstallationFormIn,
  type InstallationFormOut,
} from '../schemas/forms';
import { INSTALLATION_STATUS_LABELS } from './StatusBadges';
import { NativeSelect } from './NativeSelect';

/** Planifier / modifier une pose : date, équipe, véhicule, avec alerte de double réservation. */
export function InstallationFormSheet({
  open,
  onOpenChange,
  installation,
  projectId,
  date,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  installation?: Installation | null;
  projectId?: string;
  date?: string;
}) {
  const lookups = useLookups();
  const vehicles = useVehicles();
  const listId = useId();
  const projects = useList('projects', { orderBy: { field: 'code', direction: 'desc' } });
  const all = useList('installations');
  const create = useCreate('installations', ['projects']);
  const update = useUpdate('installations', ['projects']);

  const defaults = useMemo<InstallationFormIn>(
    () => ({
      project_id: installation?.project_id ?? projectId ?? '',
      scheduled_date: installation?.scheduled_date ?? date ?? todayIso(),
      start_time: installation?.start_time ?? '07:30',
      team_lead_id: installation?.team_lead_id ?? '',
      team_member_ids: installation?.team_member_ids ?? [],
      vehicle: installation?.vehicle ?? '',
      status: installation?.status ?? 'planifiee',
    }),
    [installation, projectId, date],
  );
  const form = useForm<InstallationFormIn, unknown, InstallationFormOut>({
    resolver: zodResolver(installationFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const values = form.watch();
  const conflicts = useMemo(
    () =>
      findBookingConflicts(
        {
          id: installation?.id,
          scheduled_date: values.scheduled_date,
          vehicle: values.vehicle,
          team_lead_id: values.team_lead_id,
          team_member_ids: values.team_member_ids,
        },
        all.data ?? [],
        lookups.employeeLabel,
      ),
    [values.scheduled_date, values.vehicle, values.team_lead_id, values.team_member_ids, all.data, installation?.id, lookups],
  );

  const projectOptions = useMemo(() => {
    const list = projects.data ?? [];
    const current = installation?.project_id ?? projectId;
    const open = OPEN_PROJECT_STATUSES as readonly string[];
    return list
      .filter((p) => p.id === current || open.includes(p.status))
      .map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }));
  }, [projects.data, installation?.project_id, projectId]);

  const submit = form.handleSubmit(async (v) => {
    try {
      const payload = { ...v, team_lead_id: v.team_lead_id ?? null };
      if (installation) await update.mutateAsync({ id: installation.id, patch: payload });
      else await create.mutateAsync(payload);
      notify.success(installation ? 'Pose mise à jour' : 'Pose planifiée');
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    }
  });

  const { errors, isSubmitting } = form.formState;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="md:max-w-lg">
        <div className="pr-10">
          <SheetTitle className="font-display text-lg font-semibold">
            {installation ? 'Modifier la pose' : 'Planifier une pose'}
          </SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            Date, équipe et véhicule.
          </SheetDescription>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Projet" required error={errors.project_id?.message}>
            <NativeSelect {...form.register('project_id')} placeholder="Choisir un projet…" options={projectOptions} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" required error={errors.scheduled_date?.message}>
              <Input type="date" {...form.register('scheduled_date')} />
            </FormField>
            <FormField label="Heure" error={errors.start_time?.message}>
              <Input type="time" {...form.register('start_time')} />
            </FormField>
          </div>
          <FormField label="Chef d’équipe">
            <NativeSelect
              {...form.register('team_lead_id')}
              placeholder="—"
              options={lookups.posers.map((e) => ({ value: e.id, label: employeeName(e) }))}
            />
          </FormField>
          <Controller
            control={form.control}
            name="team_member_ids"
            render={({ field }) => (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-sm font-medium">Équipe</legend>
                <div className="flex flex-wrap gap-2">
                  {lookups.posers
                    .filter((e) => e.id !== values.team_lead_id)
                    .map((e) => {
                      const on = field.value.includes(e.id);
                      return (
                        <button
                          key={e.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            field.onChange(on ? field.value.filter((x) => x !== e.id) : [...field.value, e.id])
                          }
                          className={cn(
                            'min-h-11 rounded-full border px-3 text-sm transition-colors md:min-h-9',
                            on ? 'border-primary bg-primary/15 text-primary-ink' : 'border-border text-muted-foreground hover:border-primary/40',
                          )}
                        >
                          {employeeName(e)}
                        </button>
                      );
                    })}
                </div>
              </fieldset>
            )}
          />
          <FormField label="Véhicule" hint="Choisissez dans la liste ou saisissez une immatriculation.">
            <Input list={listId} {...form.register('vehicle')} />
          </FormField>
          <datalist id={listId}>
            {vehicles.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          {installation && (
            <FormField label="Statut">
              <NativeSelect
                {...form.register('status')}
                options={Object.entries(INSTALLATION_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </FormField>
          )}
          {conflicts.length > 0 && (
            <div role="alert" className="flex gap-2 rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Double réservation ce jour-là</p>
                <ul className="mt-1 list-disc pl-4">
                  {[...new Set(conflicts.map((c) => `${c.reason === 'vehicule' ? 'Véhicule' : 'Poseur'} : ${c.detail}`))].map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
            <Save /> {installation ? 'Enregistrer' : 'Planifier la pose'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
