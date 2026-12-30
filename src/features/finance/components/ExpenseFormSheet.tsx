import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Paperclip, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { usePermission } from '@/auth';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type CashAccount,
} from '@/domain';
import { cn } from '@/lib/cn';
import { todayIso } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { attachToExpense } from '../api/attachments';
import { createExpense } from '../api/treasury';
import { useSyscohadaMapping } from '../hooks/useSyscohadaMapping';
import { expenseFormSchema, type ExpenseFormIn, type ExpenseFormOut } from '../schemas/forms';
import { NativeSelect } from './NativeSelect';

const LAST_ACCOUNT_KEY = 'artech.finance.last-expense-account';

/** Nouvelle dépense : catégorie en un appui, montant, compte, pièce jointe. */
export function ExpenseFormSheet({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  accounts: CashAccount[];
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(expert);
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const { mapping } = useSyscohadaMapping();
  const projects = useList('projects', { where: { status: ['a_planifier', 'mesures', 'en_production', 'pret_pose', 'en_pose', 'sav'] }, orderBy: { field: 'code', direction: 'desc' } });
  const suppliers = useList('suppliers', { orderBy: { field: 'name' } }, { enabled: usePermission('suppliers.view') });

  const defaults = (): ExpenseFormIn => {
    const last = localStorage.getItem(LAST_ACCOUNT_KEY);
    const caisse = accounts.find((a) => a.type === 'caisse');
    return {
      category: 'carburant',
      label: '',
      amount: '' as unknown as number,
      expense_date: todayIso(),
      cash_account_id: accounts.some((a) => a.id === last) ? last : (caisse?.id ?? ''),
      payment_method: 'especes',
      project_id: '',
      supplier_id: '',
      reference: '',
      syscohada_account: '',
      notes: '',
    };
  };
  const form = useForm<ExpenseFormIn, unknown, ExpenseFormOut>({ resolver: zodResolver(expenseFormSchema), defaultValues: defaults() });
  useEffect(() => {
    if (open) {
      form.reset(defaults());
      setFiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pré-remplissage : moyen de paiement selon le compte (caisse → espèces, banque → virement).
  const accountId = form.watch('cash_account_id');
  useEffect(() => {
    const acc = accounts.find((a) => a.id === accountId);
    if (acc) form.setValue('payment_method', acc.type === 'caisse' ? 'especes' : acc.type === 'mobile_money' ? 'mobile_money' : 'virement');
  }, [accountId, accounts, form]);
  const category = form.watch('category');

  const submit = form.handleSubmit(async (v) => {
    try {
      const expense = await createExpense(ds, {
        ...v,
        syscohada_account: v.syscohada_account ?? mapping.categories[v.category] ?? null,
      });
      for (const f of files) await attachToExpense(ds, expense.id, f);
      if (v.cash_account_id) localStorage.setItem(LAST_ACCOUNT_KEY, v.cash_account_id);
      await Promise.all(['expenses', 'transactions', 'cash_accounts', 'documents'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      notify.success('Dépense enregistrée', v.cash_account_id ? 'Le décaissement a été passé sur le compte.' : undefined);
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
          <SheetTitle className="font-display text-lg font-semibold">Nouvelle dépense</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Le compte choisi est débité automatiquement.</SheetDescription>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Controller
            control={form.control}
            name="category"
            render={({ field }) => (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">Catégorie</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {EXPENSE_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={field.value === c}
                      onClick={() => field.onChange(c)}
                      className={cn(
                        'min-h-11 rounded-control border px-2 text-sm transition-colors',
                        field.value === c ? 'border-primary bg-primary/15 font-medium text-primary-ink' : 'border-border text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      {EXPENSE_CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
          />
          <FormField label="Montant" required error={errors.amount?.message}>
            <Input inputMode="numeric" end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>} {...form.register('amount')} />
          </FormField>
          <FormField label="Libellé" required error={errors.label?.message}>
            <Input placeholder={`Ex. ${EXPENSE_CATEGORY_LABELS[category]}`} {...form.register('label')} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" error={errors.expense_date?.message}>
              <Input type="date" {...form.register('expense_date')} />
            </FormField>
            <FormField label="Payé depuis">
              <NativeSelect {...form.register('cash_account_id')} placeholder="Non payé" options={accounts.filter((a) => a.is_active).map((a) => ({ value: a.id, label: a.name }))} />
            </FormField>
          </div>
          <div>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept="image/*,application/pdf"
              capture="environment"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
            <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} className="w-full">
              <Paperclip /> Joindre le justificatif (photo ou PDF)
            </Button>
            {files.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                    <Paperclip className="h-3.5 w-3.5 text-primary-ink" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Retirer ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" onClick={() => setMore((m) => !m)} className="flex min-h-11 items-center gap-2 text-sm font-medium text-primary-ink" aria-expanded={more}>
            <ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} /> Plus d’options
          </button>
          {more && (
            <div className="flex flex-col gap-4">
              <FormField label="Moyen de paiement">
                <NativeSelect {...form.register('payment_method')} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))} />
              </FormField>
              <FormField label="Projet (rentabilité)" hint="Imputer la dépense à un chantier.">
                <NativeSelect {...form.register('project_id')} placeholder="—" options={(projects.data ?? []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
              </FormField>
              {(suppliers.data?.length ?? 0) > 0 && (
                <FormField label="Fournisseur">
                  <NativeSelect {...form.register('supplier_id')} placeholder="—" options={(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))} />
                </FormField>
              )}
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Référence">
                  <Input placeholder="N° facture" {...form.register('reference')} />
                </FormField>
                <FormField label="Compte SYSCOHADA" error={errors.syscohada_account?.message} hint={`Par défaut : ${mapping.categories[category] ?? mapping.suspense}`}>
                  <Input inputMode="numeric" {...form.register('syscohada_account')} />
                </FormField>
              </div>
              <FormField label="Notes">
                <Textarea rows={2} {...form.register('notes')} />
              </FormField>
            </div>
          )}
          <Button type="submit" size="lg" loading={isSubmitting}>
            <Save /> Enregistrer la dépense
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
