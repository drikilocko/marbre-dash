import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { FormWizard, notify, PageHeader, type WizardStep } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDataSource } from '@/data/DataContext';
import { useList } from '@/data/hooks';
import { CONTRACT_TYPE_LABELS, CONTRACT_TYPES } from '@/domain';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { InfoRow } from '../components/Bits';
import { EmployeeSelect } from '../components/EmployeeSelect';
import { useHrAccess, useHrLookups, useHrSettings, useInvalidate } from '../hooks/useHr';
import { acquiredForYear } from '../lib/leave';

const optText = z.string().trim().optional();
const formSchema = z
  .object({
    first_name: z.string().trim().min(2, 'Prénom requis'),
    last_name: z.string().trim().min(2, 'Nom requis'),
    gender: z.enum(['M', 'F']),
    birth_date: optText,
    phone: z.string().trim().min(8, 'Numéro trop court'),
    email: z.union([z.literal(''), z.string().trim().email('E-mail invalide')]).optional(),
    address: optText,
    id_card_number: optText,
    emergency_contact: optText,
    position_id: z.string().uuid('Choisissez un poste'),
    department_id: z.string().uuid('Choisissez un département'),
    manager_id: z.string().uuid().nullable(),
    hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date requise'),
    contract_type: z.enum(CONTRACT_TYPES),
    cnss_number: optText,
    base_salary: z.coerce.number().int('Montant entier en FCFA').min(0).optional(),
    daily_rate: z.coerce.number().int().min(0).optional(),
    weekly_hours: z.coerce.number().min(1).max(72).default(40),
    end_date: optText,
    bank_name: optText,
    rib: optText,
  })
  .refine((v) => v.contract_type !== 'cdd' || Boolean(v.end_date), {
    path: ['end_date'],
    message: 'Date de fin obligatoire pour un CDD',
  });
type FormValues = z.input<typeof formSchema>;

const nil = (v: string | undefined | null) => (v && v.trim() ? v.trim() : null);

export default function EmployeeNewPage() {
  const navigate = useNavigate();
  const ds = useDataSource();
  const invalidate = useInvalidate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const { leaves } = useHrSettings();
  const contracts = useList(
    'contracts',
    { where: { status: 'actif' } },
    { enabled: access.viewSalary },
  );
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      gender: 'M',
      hire_date: todayIso(),
      contract_type: 'cdi',
      weekly_hours: 40,
      manager_id: null,
      position_id: '',
      department_id: '',
    },
  });
  const { register, control, watch, setValue, formState } = form;
  const errors = formState.errors;
  const positionId = watch('position_id');
  const contractType = watch('contract_type');

  // Pré-remplissage : département et responsable du poste, salaire habituel du poste.
  const salaryByPosition = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const c of contracts.data ?? []) {
      const e = lk.employeeById.get(c.employee_id);
      if (!e) continue;
      m.set(e.position_id, [...(m.get(e.position_id) ?? []), c.base_salary]);
    }
    return m;
  }, [contracts.data, lk.employeeById]);

  useEffect(() => {
    const pos = positionId ? lk.positionById.get(positionId) : undefined;
    if (!pos) return;
    setValue('department_id', pos.department_id, { shouldValidate: true });
    const dept = lk.departmentById.get(pos.department_id);
    if (dept?.manager_id) setValue('manager_id', dept.manager_id);
    const salaries = salaryByPosition.get(pos.id);
    if (salaries?.length && !form.getValues('base_salary')) {
      const sorted = [...salaries].sort((a, b) => a - b);
      setValue('base_salary', sorted[Math.floor(sorted.length / 2)]);
    }
  }, [positionId, lk.positionById, lk.departmentById, salaryByPosition, setValue, form]);

  const showMore = expert || more;

  const submit = form.handleSubmit(async (v) => {
    setSaving(true);
    try {
      const repo = ds.repo('employees');
      const existing = await repo.list({ includeDeleted: true });
      const max = existing.reduce(
        (m, e) => Math.max(m, Number(/(\d+)$/.exec(e.matricule)?.[1] ?? 0)),
        0,
      );
      const matricule = `ART-${String(max + 1).padStart(3, '0')}`;
      const emp = await repo.create({
        matricule,
        first_name: v.first_name,
        last_name: v.last_name,
        gender: v.gender,
        birth_date: nil(v.birth_date),
        phone: v.phone,
        email: nil(v.email),
        address: nil(v.address),
        position_id: v.position_id,
        department_id: v.department_id,
        manager_id: v.manager_id ?? null,
        hire_date: v.hire_date,
        contract_type: v.contract_type,
        status: 'actif',
        cnss_number: nil(v.cnss_number),
        id_card_number: nil(v.id_card_number),
        emergency_contact: nil(v.emergency_contact),
        qr_code: `EMP:${matricule}`,
        skills: {},
      });
      if (access.editContract && v.base_salary !== undefined) {
        await ds.repo('contracts').create({
          employee_id: emp.id,
          type: v.contract_type,
          start_date: v.hire_date,
          end_date: nil(v.end_date),
          base_salary: Number(v.base_salary),
          daily_rate:
            v.contract_type === 'journalier' && v.daily_rate ? Number(v.daily_rate) : null,
          weekly_hours: Number(v.weekly_hours ?? 40),
          bank_name: nil(v.bank_name),
          rib: nil(v.rib),
          status: 'actif',
        });
      }
      if (access.requestLeave || access.validateLeave) {
        const year = Number(v.hire_date.slice(0, 4));
        await ds.repo('leave_balances').create({
          employee_id: emp.id,
          year,
          acquired: acquiredForYear(v.hire_date, year, leaves.annual_days),
          taken: 0,
          carried_over: 0,
        });
      }
      await invalidate('employees', 'contracts', 'leave_balances');
      notify.success('Employé créé', `${v.first_name} ${v.last_name} · matricule ${matricule}`);
      navigate(`/rh/employes/${emp.id}`, { replace: true });
    } catch (e) {
      notify.error(e, "Impossible de créer l'employé");
    } finally {
      setSaving(false);
    }
  });

  const values = watch();
  const steps: WizardStep[] = [
    {
      id: 'identite',
      title: 'Identité',
      description: 'Qui est le nouvel employé ?',
      validate: () => form.trigger(['first_name', 'last_name', 'gender', 'phone', 'email']),
      content: (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Prénom" required error={errors.first_name?.message}>
            <Input autoFocus autoComplete="off" {...register('first_name')} />
          </FormField>
          <FormField label="Nom" required error={errors.last_name?.message}>
            <Input autoComplete="off" {...register('last_name')} />
          </FormField>
          <FormField label="Téléphone" required error={errors.phone?.message}>
            <Input inputMode="tel" placeholder="+228 90 00 00 00" {...register('phone')} />
          </FormField>
          <FormField label="Sexe" required>
            <Controller
              control={control}
              name="gender"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="M">Homme</SelectItem>
                    <SelectItem value="F">Femme</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          {!showMore ? (
            <Button
              type="button"
              variant="ghost"
              className="justify-start sm:col-span-2"
              onClick={() => setMore(true)}
            >
              <ChevronDown /> Plus d’options (naissance, adresse, pièce d’identité…)
            </Button>
          ) : (
            <>
              <FormField label="Date de naissance">
                <Input type="date" {...register('birth_date')} />
              </FormField>
              <FormField label="E-mail" error={errors.email?.message}>
                <Input type="email" {...register('email')} />
              </FormField>
              <FormField label="Adresse" className="sm:col-span-2">
                <Input placeholder="Quartier, Lomé" {...register('address')} />
              </FormField>
              <FormField label="N° de carte d'identité">
                <Input {...register('id_card_number')} />
              </FormField>
              <FormField label="Contact d'urgence">
                <Input placeholder="Nom · téléphone" {...register('emergency_contact')} />
              </FormField>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'poste',
      title: 'Poste',
      description: 'Le département et le responsable sont pré-remplis selon le poste.',
      validate: () => form.trigger(['position_id', 'department_id', 'hire_date', 'contract_type']),
      content: (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Poste" required error={errors.position_id?.message}>
            <Controller
              control={control}
              name="position_id"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir un poste…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(lk.positions.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField label="Département" required error={errors.department_id?.message}>
            <Controller
              control={control}
              name="department_id"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(lk.departments.data ?? []).map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField label="Type de contrat" required>
            <Controller
              control={control}
              name="contract_type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTRACT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {CONTRACT_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField label="Date d'embauche" required error={errors.hire_date?.message}>
            <Input type="date" {...register('hire_date')} />
          </FormField>
          <FormField label="Responsable">
            <Controller
              control={control}
              name="manager_id"
              render={({ field }) => (
                <EmployeeSelect value={field.value ?? null} onChange={field.onChange} allowNone />
              )}
            />
          </FormField>
          <FormField label="N° CNSS" hint="Caisse nationale de sécurité sociale (Togo)">
            <Input {...register('cnss_number')} />
          </FormField>
        </div>
      ),
    },
  ];

  if (access.editContract)
    steps.push({
      id: 'contrat',
      title: 'Contrat & salaire',
      description: 'Confidentiel : visible uniquement par le Comptable et l’Administrateur.',
      validate: async () => {
        const ok = await form.trigger(['base_salary', 'end_date', 'weekly_hours']);
        const raw = form.getValues('base_salary') as unknown;
        if (raw === undefined || raw === '' || Number.isNaN(Number(raw))) {
          form.setError('base_salary', { message: 'Salaire de base requis' });
          return false;
        }
        return ok;
      },
      content: (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Salaire de base mensuel"
            required
            error={errors.base_salary?.message}
            hint="Pré-rempli avec le salaire habituel du poste"
          >
            <Input
              type="number"
              inputMode="numeric"
              end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
              {...register('base_salary')}
            />
          </FormField>
          {contractType === 'journalier' && (
            <FormField label="Taux journalier">
              <Input
                type="number"
                inputMode="numeric"
                end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
                {...register('daily_rate')}
              />
            </FormField>
          )}
          {(contractType === 'cdd' || contractType === 'interim' || contractType === 'stage') && (
            <FormField
              label="Date de fin"
              required={contractType === 'cdd'}
              error={errors.end_date?.message}
            >
              <Input type="date" {...register('end_date')} />
            </FormField>
          )}
          <FormField label="Heures par semaine">
            <Input type="number" inputMode="decimal" {...register('weekly_hours')} />
          </FormField>
          <FormField label="Banque">
            <Input placeholder="Ecobank Togo…" {...register('bank_name')} />
          </FormField>
          <FormField label="RIB">
            <Input {...register('rib')} />
          </FormField>
        </div>
      ),
    });

  steps.push({
    id: 'recap',
    title: 'Vérification',
    description: 'Le matricule et le QR de pointage sont attribués automatiquement.',
    content: (
      <dl>
        <InfoRow label="Nom">{`${values.first_name ?? ''} ${values.last_name ?? ''}`}</InfoRow>
        <InfoRow label="Téléphone">{values.phone}</InfoRow>
        <InfoRow label="Poste">{lk.positionTitle(values.position_id)}</InfoRow>
        <InfoRow label="Département">{lk.departmentName(values.department_id)}</InfoRow>
        <InfoRow label="Responsable">{lk.name(values.manager_id)}</InfoRow>
        <InfoRow label="Contrat">
          {values.contract_type ? CONTRACT_TYPE_LABELS[values.contract_type] : '—'}
        </InfoRow>
        <InfoRow label="Embauche">{formatDate(values.hire_date)}</InfoRow>
        {access.editContract && (
          <InfoRow label="Salaire de base">
            {values.base_salary ? formatMoney(Number(values.base_salary)) : '—'}
          </InfoRow>
        )}
      </dl>
    ),
  });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader
        title="Nouvel employé"
        description="Création du dossier en quelques étapes."
        icon={UserPlus}
      />
      <Card>
        <CardContent className="pt-5">
          <FormWizard
            steps={steps}
            onSubmit={() => submit()}
            submitLabel="Créer l'employé"
            submitting={saving}
            onCancel={() => navigate('/rh/employes')}
          />
        </CardContent>
      </Card>
    </div>
  );
}
