import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Save } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useDataSource } from '@/data';
import type { CashAccount } from '@/domain';
import { cn } from '@/lib/cn';
import { todayIso } from '@/lib/format';
import { ALL_CATEGORY_LABELS } from '../api/labels';
import { createTransaction } from '../api/treasury';
import { transactionFormSchema, type TransactionFormIn, type TransactionFormOut } from '../schemas/forms';
import { NativeSelect } from './NativeSelect';

const TYPES = [
  { id: 'encaissement', label: 'Entrée', icon: ArrowDownLeft, tone: 'border-success bg-success/10 text-success' },
  { id: 'decaissement', label: 'Sortie', icon: ArrowUpRight, tone: 'border-danger bg-danger/10 text-danger' },
  { id: 'virement_interne', label: 'Virement', icon: ArrowLeftRight, tone: 'border-info bg-info/10 text-info' },
] as const;

/** Saisie d'un mouvement de trésorerie (le solde du compte est mis à jour). */
export function TransactionFormSheet({
  open,
  onOpenChange,
  accounts,
  defaultAccountId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  accounts: CashAccount[];
  defaultAccountId?: string;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const defaults = (): TransactionFormIn => ({
    type: 'decaissement',
    cash_account_id: defaultAccountId ?? accounts[0]?.id ?? '',
    counterpart_account_id: '',
    amount: '' as unknown as number,
    occurred_at: todayIso(),
    label: '',
    category: '',
    reference: '',
  });
  const form = useForm<TransactionFormIn, unknown, TransactionFormOut>({ resolver: zodResolver(transactionFormSchema), defaultValues: defaults() });
  useEffect(() => {
    if (open) form.reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const type = form.watch('type');
  const accountOptions = accounts.filter((a) => a.is_active).map((a) => ({ value: a.id, label: a.name }));

  const submit = form.handleSubmit(async (v) => {
    try {
      await createTransaction(ds, { ...v, counterpart_account_id: v.type === 'virement_interne' ? v.counterpart_account_id : null });
      await Promise.all([qc.invalidateQueries({ queryKey: ['transactions'] }), qc.invalidateQueries({ queryKey: ['cash_accounts'] })]);
      notify.success('Mouvement enregistré', 'Le solde du compte est à jour.');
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
          <SheetTitle className="font-display text-lg font-semibold">Nouveau mouvement</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Caisse, banque ou Mobile Money.</SheetDescription>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Type de mouvement">
                {TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={field.value === t.id}
                    onClick={() => field.onChange(t.id)}
                    className={cn(
                      'flex min-h-16 flex-col items-center justify-center gap-1 rounded-control border text-sm font-medium transition-colors',
                      field.value === t.id ? t.tone : 'border-border text-muted-foreground hover:border-primary/40',
                    )}
                  >
                    <t.icon className="h-5 w-5" />
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          />
          <FormField label="Montant" required error={errors.amount?.message}>
            <Input inputMode="numeric" autoFocus end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>} {...form.register('amount')} />
          </FormField>
          <FormField label={type === 'virement_interne' ? 'Compte source' : 'Compte'} required error={errors.cash_account_id?.message}>
            <NativeSelect {...form.register('cash_account_id')} options={accountOptions} />
          </FormField>
          {type === 'virement_interne' && (
            <FormField label="Compte destinataire" required error={errors.counterpart_account_id?.message}>
              <NativeSelect {...form.register('counterpart_account_id')} placeholder="Choisir…" options={accountOptions} />
            </FormField>
          )}
          <FormField label="Libellé" required error={errors.label?.message}>
            <Input placeholder="Ex. Achat disques diamantés" {...form.register('label')} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" error={errors.occurred_at?.message}>
              <Input type="date" {...form.register('occurred_at')} />
            </FormField>
            <FormField label="Référence">
              <Input placeholder="N° chèque, relevé…" {...form.register('reference')} />
            </FormField>
          </div>
          {type !== 'virement_interne' && (
            <FormField label="Catégorie" hint="Sert à l’export comptable SYSCOHADA.">
              <NativeSelect
                {...form.register('category')}
                placeholder="—"
                options={Object.entries(ALL_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </FormField>
          )}
          <Button type="submit" size="lg" loading={isSubmitting}>
            <Save /> Enregistrer
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
