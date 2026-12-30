import { CalendarPlus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { notify, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { formatDate } from '@/lib/format';
import { useHrAccess, useHrSettings, useSaveSetting } from '../../hooks/useHr';
import {
  DEFAULT_TOGO_HOLIDAYS,
  holidaySchema,
  SETTING_KEYS,
  workHoursSchema,
  type Holiday,
  type WorkHours,
} from '../../lib/settings';

const describe = (h: Holiday) =>
  h.date.length === 5
    ? `Chaque année · ${formatDate(`2000-${h.date}`, 'dayMonth')}`
    : formatDate(h.date, 'long');

/** Jours fériés (Togo par défaut, modifiables) et horaires de travail. */
export function HolidaysSettings() {
  const access = useHrAccess();
  const { holidays, workHours, readable } = useHrSettings();
  const save = useSaveSetting();
  const confirm = useConfirm();
  const [list, setList] = useState<Holiday[]>(holidays);
  const [date, setDate] = useState('');
  const [label, setLabel] = useState('');
  const [yearly, setYearly] = useState(false);
  const [wh, setWh] = useState<WorkHours>(workHours);
  const [saving, setSaving] = useState(false);

  useEffect(() => setList(holidays), [holidays]);
  useEffect(() => setWh(workHours), [workHours]);
  const edit = access.editSettings;

  const persist = async (next: Holiday[], message: string) => {
    setSaving(true);
    try {
      await save(SETTING_KEYS.holidays, next, 'Jours fériés (Togo par défaut, paramétrables)');
      setList(next);
      notify.success(message);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  const add = () => {
    const h = { date: yearly ? date.slice(5) : date, label: label.trim() };
    const r = holidaySchema.safeParse(h);
    if (!r.success) return notify.error(new Error('Indiquez une date et un libellé.'));
    void persist(
      [...list, r.data].sort((a, b) => a.date.slice(-5).localeCompare(b.date.slice(-5))),
      'Jour férié ajouté',
    );
    setDate('');
    setLabel('');
  };

  const saveHours = async () => {
    const r = workHoursSchema.safeParse(wh);
    if (!r.success) return notify.error(new Error('Horaires invalides (format HH:mm).'));
    setSaving(true);
    try {
      await save(SETTING_KEYS.workHours, r.data, 'Horaires');
      notify.success('Horaires enregistrés');
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Jours fériés</CardTitle>
          <CardDescription>
            Liste par défaut du Togo (fêtes fixes). Ajoutez chaque année les fêtes mobiles (Pâques,
            Ascension, Pentecôte, Tabaski, Ramadan).
            {!edit && ' Seul l’administrateur peut modifier cette liste.'}
            {!readable && ' Paramètres non lisibles pour votre rôle : liste par défaut affichée.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="divide-y divide-border/60">
            {list.map((h) => (
              <li
                key={`${h.date}-${h.label}`}
                className="flex min-h-12 items-center justify-between gap-3 py-1.5"
              >
                <div>
                  <p className="text-sm font-medium">{h.label}</p>
                  <p className="text-xs capitalize text-muted-foreground">{describe(h)}</p>
                </div>
                {edit && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Retirer ${h.label}`}
                    disabled={saving}
                    onClick={() =>
                      void persist(
                        list.filter((x) => x !== h),
                        'Jour férié retiré',
                      )
                    }
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {edit && (
            <div className="grid gap-3 rounded-control border border-border p-3 sm:grid-cols-2">
              <FormField label="Date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </FormField>
              <FormField label="Libellé">
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Lundi de Pâques"
                />
              </FormField>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <Switch checked={yearly} onCheckedChange={setYearly} /> Revient chaque année
              </label>
              <div className="flex gap-2 sm:justify-end">
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: 'Revenir à la liste par défaut du Togo ?',
                        confirmLabel: 'Réinitialiser',
                      })
                    )
                      void persist(DEFAULT_TOGO_HOLIDAYS, 'Liste par défaut rétablie');
                  }}
                >
                  <RotateCcw /> Défaut
                </Button>
                <Button
                  variant="outline"
                  onClick={add}
                  loading={saving}
                  disabled={!date || !label.trim()}
                >
                  <CalendarPlus /> Ajouter
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Horaires de travail</CardTitle>
          <CardDescription>
            Servent au calcul des retards et des heures supplémentaires.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Début de journée">
            <Input
              type="time"
              disabled={!edit}
              value={wh.start}
              onChange={(e) => setWh({ ...wh, start: e.target.value })}
            />
          </FormField>
          <FormField label="Fin de journée">
            <Input
              type="time"
              disabled={!edit}
              value={wh.end}
              onChange={(e) => setWh({ ...wh, end: e.target.value })}
            />
          </FormField>
          <FormField label="Tolérance de retard (min)">
            <Input
              type="number"
              disabled={!edit}
              value={wh.late_tolerance_minutes}
              onChange={(e) => setWh({ ...wh, late_tolerance_minutes: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Seuil des heures sup (min)">
            <Input
              type="number"
              disabled={!edit}
              value={wh.overtime_threshold_minutes}
              onChange={(e) => setWh({ ...wh, overtime_threshold_minutes: Number(e.target.value) })}
            />
          </FormField>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <Switch
              disabled={!edit}
              checked={wh.saturday}
              onCheckedChange={(v) => setWh({ ...wh, saturday: v })}
            />{' '}
            Samedi travaillé
          </label>
          {wh.saturday && (
            <FormField label="Fin du samedi">
              <Input
                type="time"
                disabled={!edit}
                value={wh.saturday_end}
                onChange={(e) => setWh({ ...wh, saturday_end: e.target.value })}
              />
            </FormField>
          )}
          {edit && (
            <div className="sm:col-span-2">
              <Button variant="outline" onClick={() => void saveHours()} loading={saving}>
                <Save /> Enregistrer les horaires
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
