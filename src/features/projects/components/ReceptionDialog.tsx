import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { PenLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useDataSource } from '@/data';
import type { Installation } from '@/domain';
import { todayIso } from '@/lib/format';
import { signReception } from '../api/service';
import { receptionFormSchema, type ReceptionForm } from '../schemas/forms';
import { SignaturePad } from './SignaturePad';

/** Procès-verbal de réception : nom du signataire, réserves, signature au doigt. */
export function ReceptionDialog({
  installation,
  clientName,
  open,
  onOpenChange,
}: {
  installation: Installation;
  clientName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const [signature, setSignature] = useState<string | null>(null);
  const [sigError, setSigError] = useState<string | null>(null);
  const form = useForm<ReceptionForm>({
    resolver: zodResolver(receptionFormSchema),
    defaultValues: { signed_by: clientName, has_reserves: false, reserves: '', close_project: true },
  });
  useEffect(() => {
    if (open) {
      form.reset({
        signed_by: installation.signed_by ?? clientName,
        has_reserves: !!installation.reserves,
        reserves: installation.reserves ?? '',
        close_project: !installation.reserves,
      });
      setSignature(null);
      setSigError(null);
    }
  }, [open, installation, clientName, form]);

  const hasReserves = form.watch('has_reserves');

  const submit = form.handleSubmit(async (v) => {
    if (!signature) {
      setSigError('La signature du client est requise.');
      return;
    }
    if (v.has_reserves && v.reserves.length < 3) {
      form.setError('reserves', { message: 'Décrivez les réserves.' });
      return;
    }
    try {
      await signReception(ds, installation.id, {
        signedBy: v.signed_by,
        signatureDataUrl: signature,
        reserves: v.has_reserves ? v.reserves : null,
        closeProject: v.close_project,
        today: todayIso(),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['installations'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
      ]);
      notify.success('PV de réception signé', v.has_reserves ? 'Avec réserves.' : 'Sans réserve.');
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    }
  });

  const { errors, isSubmitting } = form.formState;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl">
        <DialogHeader>
          <DialogTitle>PV de réception</DialogTitle>
          <DialogDescription>Le client constate la bonne exécution de la pose et signe.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Nom du signataire" required error={errors.signed_by?.message}>
            <Input autoComplete="name" {...form.register('signed_by')} />
          </FormField>
          <label className="flex min-h-11 items-center justify-between gap-4 rounded-control border border-border px-4">
            <span className="text-sm font-medium">Réception avec réserves</span>
            <Controller
              control={form.control}
              name="has_reserves"
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={(on) => {
                    field.onChange(on);
                    form.setValue('close_project', !on);
                  }}
                />
              )}
            />
          </label>
          {hasReserves && (
            <FormField label="Réserves" required error={errors.reserves?.message}>
              <Textarea rows={3} placeholder="Ex. joint à reprendre sur la 3e marche" {...form.register('reserves')} />
            </FormField>
          )}
          <label className="flex min-h-11 items-center justify-between gap-4 rounded-control border border-border px-4">
            <span className="text-sm font-medium">Marquer le projet terminé</span>
            <Controller
              control={form.control}
              name="close_project"
              render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
            />
          </label>
          <div>
            <p className="mb-1.5 text-sm font-medium">Signature du client</p>
            <SignaturePad
              onChange={(d) => {
                setSignature(d);
                if (d) setSigError(null);
              }}
            />
            {sigError && (
              <p role="alert" className="mt-1 text-xs text-danger">
                {sigError}
              </p>
            )}
          </div>
          <Button type="submit" size="xl" loading={isSubmitting}>
            <PenLine /> Valider le PV signé
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
