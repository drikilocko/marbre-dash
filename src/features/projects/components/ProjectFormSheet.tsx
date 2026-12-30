import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { usePermission } from '@/auth';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useDataSource } from '@/data';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  type Project,
} from '@/domain';
import { todayIso } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { createProject } from '../api/service';
import { employeeName, useLookups } from '../hooks/useLookups';
import { projectFormSchema, type ProjectFormIn, type ProjectFormOut } from '../schemas/forms';
import { NativeSelect } from './NativeSelect';

const LAST_CLIENT_KEY = 'artech.projects.last-client';
const LAST_TYPE_KEY = 'artech.projects.last-type';

function defaults(project?: Project | null): ProjectFormIn {
  const lastClient = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_CLIENT_KEY) : null;
  const lastType = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_TYPE_KEY) : null;
  return {
    name: project?.name ?? '',
    client_id: project?.client_id ?? lastClient ?? '',
    type: project?.type ?? ((PROJECT_TYPES as readonly string[]).includes(lastType ?? '') ? (lastType as Project['type']) : 'plan_travail'),
    site_address: project?.site_address ?? '',
    city: project?.city ?? 'Lomé',
    planned_start: project?.planned_start ?? todayIso(),
    planned_end: project?.planned_end ?? '',
    manager_id: project?.manager_id ?? '',
    sale_amount: project?.sale_amount ?? 0,
    estimated_cost: project?.estimated_cost ?? 0,
    status: project?.status ?? 'a_planifier',
    progress: project?.progress ?? 0,
    notes: project?.notes ?? '',
  };
}

/** Création / modification d'un projet dans un panneau latéral (3 clics). */
export function ProjectFormSheet({
  open,
  onOpenChange,
  project,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
  onSaved?: (p: Project) => void;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const lookups = useLookups();
  const canCosts = usePermission('costs.view');
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(expert);
  const form = useForm<ProjectFormIn, unknown, ProjectFormOut>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: defaults(project),
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (open) form.reset(defaults(project));
  }, [open, project, form]);

  // Pré-remplissage : adresse du client choisi si le champ est vide.
  const clientId = form.watch('client_id');
  useEffect(() => {
    if (project || !clientId) return;
    const c = lookups.clients.find((x) => x.id === clientId);
    if (c && !form.getValues('site_address')) {
      form.setValue('site_address', [c.address, c.district].filter(Boolean).join(', '));
      form.setValue('city', c.city);
    }
  }, [clientId, lookups.clients, project, form]);

  const submit = form.handleSubmit(async (v) => {
    try {
      const payload = {
        ...v,
        manager_id: v.manager_id ?? null,
      };
      const saved = project
        ? await ds.repo('projects').update(project.id, payload)
        : await createProject(ds, payload, todayIso());
      localStorage.setItem(LAST_CLIENT_KEY, v.client_id);
      localStorage.setItem(LAST_TYPE_KEY, v.type);
      await qc.invalidateQueries({ queryKey: ['projects'] });
      notify.success(project ? 'Projet mis à jour' : `Projet ${saved.code} créé`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (e) {
      notify.error(e);
    }
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="md:max-w-lg">
        <div className="pr-10">
          <SheetTitle className="font-display text-lg font-semibold">
            {project ? `Modifier ${project.code}` : 'Nouveau projet'}
          </SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            Le numéro est attribué automatiquement.
          </SheetDescription>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Client" required error={errors.client_id?.message}>
            <NativeSelect
              {...form.register('client_id')}
              placeholder="Choisir un client…"
              options={lookups.clients.map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Nom du projet" required error={errors.name?.message}>
            <Input placeholder="Cuisine Calacatta — villa Agoè" {...form.register('name')} />
          </FormField>
          <FormField label="Type de projet" required>
            <NativeSelect
              {...form.register('type')}
              options={PROJECT_TYPES.map((t) => ({ value: t, label: PROJECT_TYPE_LABELS[t] }))}
            />
          </FormField>
          <FormField label="Adresse du chantier" required error={errors.site_address?.message}>
            <Input {...form.register('site_address')} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Début prévu" error={errors.planned_start?.message}>
              <Input type="date" {...form.register('planned_start')} />
            </FormField>
            <FormField label="Fin prévue" error={errors.planned_end?.message}>
              <Input type="date" {...form.register('planned_end')} />
            </FormField>
          </div>
          <FormField label="Prix de vente HT" error={errors.sale_amount?.message}>
            <Input inputMode="numeric" end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>} {...form.register('sale_amount')} />
          </FormField>

          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="flex min-h-11 items-center gap-2 text-sm font-medium text-primary-ink"
            aria-expanded={more}
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} />
            Plus d’options
          </button>
          {more && (
            <div className="flex flex-col gap-4">
              <FormField label="Responsable">
                <NativeSelect
                  {...form.register('manager_id')}
                  placeholder="—"
                  options={lookups.employees.map((e) => ({ value: e.id, label: employeeName(e) }))}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Ville" error={errors.city?.message}>
                  <Input {...form.register('city')} />
                </FormField>
                <FormField label="Avancement (%)" error={errors.progress?.message}>
                  <Input inputMode="numeric" {...form.register('progress')} />
                </FormField>
              </div>
              <FormField label="Statut">
                <NativeSelect
                  {...form.register('status')}
                  options={PROJECT_STATUSES.map((s) => ({ value: s, label: PROJECT_STATUS_LABELS[s] }))}
                />
              </FormField>
              {canCosts && (
                <FormField label="Coût estimé" error={errors.estimated_cost?.message}>
                  <Input inputMode="numeric" end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>} {...form.register('estimated_cost')} />
                </FormField>
              )}
              <FormField label="Notes">
                <Textarea rows={3} {...form.register('notes')} />
              </FormField>
            </div>
          )}
          <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
            <Save /> {project ? 'Enregistrer' : 'Créer le projet'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
