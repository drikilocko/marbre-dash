import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { formatMoney } from '@/lib/format';
import { useHrAccess, useHrSettings, useSaveSetting } from '../hooks/useHr';
import {
  leaveSettingsSchema,
  payrollSettingsSchema,
  SETTING_KEYS,
  type LeaveSettings,
  type PayrollSettings,
} from '../lib/settings';
import { PayrollWarning } from './Bits';

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

/** Barème de paie et droits à congés : tout est paramétrable, rien n'est codé en dur. */
export function PayrollSettingsForm() {
  const access = useHrAccess();
  const { payroll, leaves, readable } = useHrSettings();
  const save = useSaveSetting();
  const [p, setP] = useState<PayrollSettings>(payroll);
  const [l, setL] = useState<LeaveSettings>(leaves);
  const [saving, setSaving] = useState(false);
  useEffect(() => setP(payroll), [payroll]);
  useEffect(() => setL(leaves), [leaves]);
  const edit = access.editSettings;

  const submit = async () => {
    const r = payrollSettingsSchema.safeParse(p);
    const rl = leaveSettingsSchema.safeParse(l);
    if (!r.success || !rl.success)
      return notify.error(
        new Error('Valeurs invalides : vérifiez les taux (0 à 100) et les tranches.'),
      );
    setSaving(true);
    try {
      await save(SETTING_KEYS.payroll, r.data, 'Règles de paie (Togo par défaut, paramétrables)');
      await save(SETTING_KEYS.leaves, rl.data, 'Droits à congés (paramétrables)');
      notify.success('Barème enregistré', 'Il s’appliquera aux prochaines paies.');
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof PayrollSettings, suffix: string, hint?: string) => (
    <FormField label={label} hint={hint}>
      <Input
        type="number"
        inputMode="decimal"
        disabled={!edit}
        value={(p[key] as number | null) ?? ''}
        end={<span className="pr-3 text-xs text-muted-foreground">{suffix}</span>}
        onChange={(e) => setP({ ...p, [key]: num(e.target.value) })}
      />
    </FormField>
  );

  const brackets = p.irpp_brackets;
  return (
    <div className="flex flex-col gap-4">
      <PayrollWarning text={p.warning} />
      {(!edit || !readable) && (
        <p className="text-sm text-muted-foreground">
          {!readable
            ? 'Les paramètres ne sont pas lisibles pour votre rôle : les valeurs de démonstration sont affichées.'
            : 'Consultation seule : seul l’administrateur peut modifier le barème (permission « Paramètres — Modifier »).'}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cotisations et heures supplémentaires</CardTitle>
            <CardDescription>CNSS (Togo) — taux de démonstration à confirmer.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {field('CNSS part salariale', 'cnss_employee_rate', '%')}
            {field('CNSS part patronale', 'cnss_employer_rate', '%')}
            {field('Plafond mensuel CNSS', 'cnss_ceiling', 'FCFA', 'Vide = sans plafond')}
            {field('Majoration heures sup', 'overtime_rate', '×', '1,25 = +25 %')}
            {field(
              'Jours de référence / mois',
              'working_days_per_month',
              'j',
              'Prorata des absences',
            )}
            {field('Abattement avant IRPP', 'irpp_allowance_rate', '%', 'Frais professionnels')}
            <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
              <Switch
                disabled={!edit}
                checked={p.deduct_unpaid_absences}
                onCheckedChange={(v) => setP({ ...p, deduct_unpaid_absences: v })}
              />
              Déduire les absences et congés sans solde du salaire de base
            </label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Barème IRPP mensuel</CardTitle>
            <CardDescription>
              Impôt progressif par tranches du revenu imposable (brut − CNSS − abattement).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {brackets.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2">
                <FormField
                  label={i === 0 ? 'Jusqu’à' : `Tranche ${i + 1} jusqu’à`}
                  hint={b.up_to === null ? 'Dernière tranche (au-delà)' : undefined}
                >
                  <Input
                    type="number"
                    disabled={!edit}
                    value={b.up_to ?? ''}
                    placeholder="au-delà"
                    end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
                    onChange={(e) =>
                      setP({
                        ...p,
                        irpp_brackets: brackets.map((x, j) =>
                          j === i ? { ...x, up_to: num(e.target.value) } : x,
                        ),
                      })
                    }
                  />
                </FormField>
                <FormField label="Taux">
                  <Input
                    type="number"
                    disabled={!edit}
                    value={b.rate}
                    end={<span className="pr-3 text-xs text-muted-foreground">%</span>}
                    onChange={(e) =>
                      setP({
                        ...p,
                        irpp_brackets: brackets.map((x, j) =>
                          j === i ? { ...x, rate: Number(e.target.value) } : x,
                        ),
                      })
                    }
                  />
                </FormField>
                {edit && brackets.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Retirer la tranche"
                    onClick={() =>
                      setP({ ...p, irpp_brackets: brackets.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 />
                  </Button>
                ) : (
                  <span className="w-11" />
                )}
              </div>
            ))}
            {edit && (
              <Button
                variant="ghost"
                className="self-start"
                onClick={() =>
                  setP({ ...p, irpp_brackets: [...brackets, { up_to: null, rate: 0 }] })
                }
              >
                <Plus /> Ajouter une tranche
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Exemple : {formatMoney(brackets[0]?.up_to ?? 0)} exonérés au taux de{' '}
              {brackets[0]?.rate ?? 0} %.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Congés payés</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Jours acquis par an">
              <Input
                type="number"
                disabled={!edit}
                value={l.annual_days}
                onChange={(e) => setL({ ...l, annual_days: Number(e.target.value) })}
              />
            </FormField>
            <label className="flex min-h-11 items-center gap-3 self-end text-sm">
              <Switch
                disabled={!edit}
                checked={l.count_saturday}
                onCheckedChange={(v) => setL({ ...l, count_saturday: v })}
              />{' '}
              Le samedi est décompté
            </label>
          </CardContent>
        </Card>
      </div>
      {edit && (
        <div>
          <Button variant="outline" size="lg" onClick={() => void submit()} loading={saving}>
            <Save /> Enregistrer le barème
          </Button>
        </div>
      )}
    </div>
  );
}
