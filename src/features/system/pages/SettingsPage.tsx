import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Database, Moon, Palette, RotateCcw, Save, Settings, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Can } from '@/auth/Can';
import { notify, PageHeader, useConfirm } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useDataRuntime } from '@/data/DataContext';
import { useList, useUpdate } from '@/data/hooks';
import { resetLocalDatabase } from '@/data/seed';
import { formatPercent } from '@/lib/format';
import { useUiStore } from '@/stores/ui';

const companySchema = z.object({
  name: z.string().trim().min(2, 'Nom requis'),
  slogan: z.string().trim(),
  address: z.string().trim().min(3, 'Adresse requise'),
  phone: z.string().trim().min(8, 'Téléphone requis'),
  email: z.string().trim().email('E-mail invalide'),
  nif: z.string().trim(),
  rccm: z.string().trim(),
});
type Company = z.infer<typeof companySchema>;

export default function SettingsPage() {
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const expert = useUiStore((s) => s.expertMode);
  const setExpert = useUiStore((s) => s.setExpertMode);
  const runtime = useDataRuntime();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const settings = useList('settings');
  const update = useUpdate('settings');

  const companyRow = settings.data?.find((s) => s.key === 'company');
  const tax = settings.data?.find((s) => s.key === 'tax')?.value as
    { vat_rate?: number } | undefined;
  const form = useForm<Company>({ resolver: zodResolver(companySchema) });
  useEffect(() => {
    if (companyRow) form.reset(companyRow.value as Company);
  }, [companyRow, form]);

  const saveCompany = form.handleSubmit(async (values) => {
    if (!companyRow) return;
    try {
      await update.mutateAsync({
        id: companyRow.id,
        patch: { value: { ...(companyRow.value as object), ...values } },
      });
      notify.success('Coordonnées enregistrées');
    } catch (e) {
      notify.error(e);
    }
  });

  const resetDemo = async () => {
    if (!runtime.db) return;
    const ok = await confirm({
      title: 'Recharger les données de démonstration ?',
      description:
        'Toutes les données locales de ce poste seront remplacées par un jeu de démonstration neuf. Action irréversible.',
      confirmLabel: 'Recharger',
      destructive: true,
    });
    if (!ok) return;
    await resetLocalDatabase(runtime.db);
    await queryClient.invalidateQueries();
    notify.success('Données de démonstration rechargées');
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Paramètres"
        description="Apparence, société, fiscalité et données."
        icon={Settings}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-primary-ink" /> Apparence
            </CardTitle>
            <CardDescription>Le thème est enregistré sur ce poste.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`flex min-h-20 flex-col items-start justify-between rounded-card border p-4 text-left transition-colors ${theme === t ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40'}`}
                  aria-pressed={theme === t}
                >
                  {t === 'dark' ? (
                    <Moon className="h-5 w-5 text-primary-ink" />
                  ) : (
                    <Sun className="h-5 w-5 text-primary-ink" />
                  )}
                  <span className="text-sm font-medium">
                    {t === 'dark' ? 'Sombre — anthracite & or' : 'Clair — travertin'}
                  </span>
                </button>
              ))}
            </div>
            <label className="flex min-h-11 items-center justify-between gap-4 rounded-control border border-border px-4">
              <span>
                <span className="block text-sm font-medium">Mode expert</span>
                <span className="block text-xs text-muted-foreground">
                  Affiche directement les champs avancés (« Plus d’options »).
                </span>
              </span>
              <Switch checked={expert} onCheckedChange={setExpert} />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary-ink" /> Données & fiscalité
            </CardTitle>
            <CardDescription>
              Localisation : Togo · FCFA (XOF) sans décimales · fuseau Africa/Lomé.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between rounded-control border border-border px-4 py-3">
              <span>Stockage</span>
              {runtime.config.mode === 'local' ? (
                <Badge tone="warning">Local (ce poste, démonstration)</Badge>
              ) : (
                <Badge tone="success">Supabase (synchronisé)</Badge>
              )}
            </div>
            <div className="flex items-center justify-between rounded-control border border-border px-4 py-3">
              <span>TVA par défaut</span>
              <span className="num font-medium">{formatPercent(tax?.vat_rate ?? 18, 0)}</span>
            </div>
            {runtime.db && (
              <Can I="system.settings.update">
                <Button variant="outline" onClick={() => void resetDemo()}>
                  <RotateCcw /> Recharger les données de démonstration
                </Button>
              </Can>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary-ink" /> Société
          </CardTitle>
          <CardDescription>
            Utilisé sur les en-têtes des devis, factures et bulletins.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveCompany} className="grid gap-4 md:grid-cols-2" noValidate>
            <FormField label="Raison sociale" required error={form.formState.errors.name?.message}>
              <Input {...form.register('name')} />
            </FormField>
            <FormField label="Slogan" error={form.formState.errors.slogan?.message}>
              <Input {...form.register('slogan')} />
            </FormField>
            <FormField
              label="Adresse"
              required
              error={form.formState.errors.address?.message}
              className="md:col-span-2"
            >
              <Input {...form.register('address')} />
            </FormField>
            <FormField label="Téléphone" required error={form.formState.errors.phone?.message}>
              <Input inputMode="tel" {...form.register('phone')} />
            </FormField>
            <FormField label="E-mail" required error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register('email')} />
            </FormField>
            <FormField label="NIF" hint="Numéro d'identification fiscale (OTR)">
              <Input {...form.register('nif')} />
            </FormField>
            <FormField label="RCCM">
              <Input {...form.register('rccm')} />
            </FormField>
            <Can I="system.settings.update">
              <div className="md:col-span-2">
                <Button type="submit" size="lg" loading={update.isPending}>
                  <Save /> Enregistrer
                </Button>
              </div>
            </Can>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
