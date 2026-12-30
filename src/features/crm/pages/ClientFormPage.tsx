import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ErrorState,
  FormWizard,
  LoadingState,
  PageHeader,
  notify,
  type WizardStep,
} from '@/components/shared';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useEntity, useUpdate } from '@/data';
import { ACQUISITION_SOURCES, CLIENT_TYPES, CLIENT_TYPE_LABELS, SOURCE_LABELS } from '@/domain';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui';
import { useCrmService } from '../api/crmService';
import { NumberInput } from '../components/NumberInput';
import { SelectField } from '../components/SelectField';
import {
  EMPTY_CLIENT_FORM,
  STEP_FIELDS,
  clientFormSchema,
  fromClient,
  toClientInput,
  type ClientFormValues,
} from '../schemas/client';

/** Création (wizard 3 étapes) et modification d'un client. */
export default function ClientFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const service = useCrmService();
  const update = useUpdate('clients');
  const existing = useEntity('clients', id);
  const leadId = params.get('lead');
  const lead = useEntity('leads', leadId);
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: EMPTY_CLIENT_FORM,
    mode: 'onTouched',
  });
  const { register, control, formState, reset, trigger, handleSubmit, watch } = form;
  const e = formState.errors;

  useEffect(() => {
    if (existing.data) reset(fromClient(existing.data));
  }, [existing.data, reset]);
  useEffect(() => {
    if (lead.data && !id)
      reset({
        ...EMPTY_CLIENT_FORM,
        name: lead.data.name,
        phone: lead.data.phone,
        email: lead.data.email ?? '',
        source: lead.data.source,
        status: 'prospect',
      });
  }, [lead.data, id, reset]);

  if (id && existing.isPending) return <LoadingState rows={6} />;
  if (id && existing.isError)
    return <ErrorState error={existing.error} onRetry={() => void existing.refetch()} />;

  const type = watch('type');
  const showMore = expert || more || Boolean(id);

  const submit = handleSubmit(async (v) => {
    setSaving(true);
    try {
      if (id && existing.data) {
        await update.mutateAsync({ id, patch: toClientInput(v) });
        notify.success('Fiche client mise à jour');
        navigate(`/clients/${id}`, { replace: true });
      } else {
        const c = await service.createClient(toClientInput(v), {
          site: v.site_address.trim()
            ? {
                label: 'Chantier principal',
                address: v.site_address.trim(),
                city: v.city,
                district: v.district || null,
              }
            : null,
          contact: v.contact_name.trim()
            ? {
                name: v.contact_name.trim(),
                role: v.contact_role || null,
                phone: v.contact_phone || null,
              }
            : null,
          fromLeadId: leadId,
        });
        notify.success(`Client ${c.name} créé`, c.code);
        navigate(`/clients/${c.id}`, { replace: true });
      }
    } catch (err) {
      notify.error(err, 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  });

  const steps: WizardStep[] = [
    {
      id: 'identity',
      title: 'Identité',
      description: 'Qui est le client ?',
      validate: () => trigger([...STEP_FIELDS.identity]),
      content: (
        <div className="flex flex-col gap-4">
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <div
                role="radiogroup"
                aria-label="Type de client"
                className="grid grid-cols-2 gap-2 sm:grid-cols-5"
              >
                {CLIENT_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={field.value === t}
                    onClick={() => field.onChange(t)}
                    className={cn(
                      'min-h-12 rounded-control border px-2 text-sm transition-colors',
                      field.value === t
                        ? 'border-primary bg-primary/15 text-primary-ink'
                        : 'border-border text-muted-foreground hover:border-primary/40',
                    )}
                  >
                    {CLIENT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            )}
          />
          <FormField
            label={type === 'particulier' ? 'Nom complet' : 'Nom du contact / raison sociale'}
            required
            error={e.name?.message}
          >
            <Input {...register('name')} placeholder="Ex. M. Kodjo Agbodjan" autoFocus />
          </FormField>
          {type !== 'particulier' && (
            <FormField label="Société" error={e.company?.message}>
              <Input {...register('company')} />
            </FormField>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Téléphone" required error={e.phone?.message}>
              <Input {...register('phone')} type="tel" inputMode="tel" />
            </FormField>
            <FormField label="E-mail" error={e.email?.message}>
              <Input {...register('email')} type="email" inputMode="email" />
            </FormField>
          </div>
        </div>
      ),
    },
    {
      id: 'address',
      title: 'Adresse & chantier',
      description: 'Où le joindre et où se fera la pose ?',
      validate: () => trigger([...STEP_FIELDS.address]),
      content: (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Ville" required error={e.city?.message}>
              <Input {...register('city')} />
            </FormField>
            <FormField label="Quartier">
              <Input {...register('district')} placeholder="Ex. Bè, Agoè, Tokoin…" />
            </FormField>
          </div>
          <FormField label="Adresse">
            <Input {...register('address')} />
          </FormField>
          {!id && (
            <>
              <FormField label="Adresse du chantier" hint="Laissez vide si c'est la même adresse">
                <Input {...register('site_address')} />
              </FormField>
              {type !== 'particulier' && (
                <Card className="grid gap-3 p-3 sm:grid-cols-3">
                  <FormField label="Contact sur place">
                    <Input {...register('contact_name')} />
                  </FormField>
                  <FormField label="Fonction">
                    <Input {...register('contact_role')} placeholder="Chef de chantier…" />
                  </FormField>
                  <FormField label="Téléphone">
                    <Input {...register('contact_phone')} type="tel" />
                  </FormField>
                </Card>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      id: 'terms',
      title: 'Conditions',
      description: 'Source, étiquettes, conditions de paiement.',
      validate: () => trigger([...STEP_FIELDS.terms]),
      content: (
        <div className="flex flex-col gap-4">
          <Controller
            control={control}
            name="source"
            render={({ field }) => (
              <SelectField
                label="Comment nous a-t-il connus ?"
                value={field.value}
                onChange={field.onChange}
                options={ACQUISITION_SOURCES.map((s) => ({ value: s, label: SOURCE_LABELS[s] }))}
              />
            )}
          />
          <FormField label="Étiquettes" hint="Séparées par des virgules : VIP, fidèle, export…">
            <Input {...register('tags')} />
          </FormField>
          {!expert && !id && (
            <button
              type="button"
              onClick={() => setMore((m) => !m)}
              aria-expanded={more}
              className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-primary-ink"
            >
              <ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />
              Plus d'options (NIF, RCCM, crédit)
            </button>
          )}
          {showMore && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="NIF">
                  <Input {...register('nif')} />
                </FormField>
                <FormField label="RCCM">
                  <Input {...register('rccm')} placeholder="TG-LOM-…" />
                </FormField>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="payment_terms_days"
                  render={({ field }) => (
                    <FormField label="Délai de paiement" error={e.payment_terms_days?.message}>
                      <NumberInput
                        value={field.value}
                        onValueChange={field.onChange}
                        unit="jours"
                      />
                    </FormField>
                  )}
                />
                <Controller
                  control={control}
                  name="credit_limit"
                  render={({ field }) => (
                    <FormField label="Plafond de crédit" error={e.credit_limit?.message}>
                      <NumberInput value={field.value} onValueChange={field.onChange} unit="FCFA" />
                    </FormField>
                  )}
                />
              </div>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <SelectField
                    label="Statut"
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: 'actif', label: 'Actif' },
                      { value: 'prospect', label: 'Prospect' },
                      { value: 'inactif', label: 'Inactif' },
                    ]}
                  />
                )}
              />
              <FormField label="Notes">
                <Textarea {...register('notes')} />
              </FormField>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={id ? `Modifier ${existing.data?.name ?? 'le client'}` : 'Nouveau client'}
        description="3 étapes, moins d'une minute."
        icon={UserPlus}
      />
      <Card className="p-4 md:p-6">
        <form onSubmit={(ev) => ev.preventDefault()}>
          <FormWizard
            steps={steps}
            onSubmit={() => submit()}
            submitting={saving}
            submitLabel={id ? 'Enregistrer' : 'Créer le client'}
            onCancel={() => navigate(-1)}
          />
        </form>
      </Card>
    </div>
  );
}
