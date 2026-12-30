import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  FormWizard,
  LoadingState,
  notify,
  PageHeader,
  type WizardStep,
} from '@/components/shared';
import { Card, CardContent } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useDataSource } from '@/data/DataContext';
import { useList } from '@/data/hooks';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { computeEntry, createPayrollRun, preparePayroll, type PayrollEntry } from '../api/hrApi';
import { InfoRow, PayrollWarning } from '../components/Bits';
import { useHrSettings, useInvalidate } from '../hooks/useHr';
import { fullName } from '../lib/labels';
import { formatHours, payrollTotals, shiftPeriod } from '../lib/payroll';

const n = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v.replace(',', '.')) || 0));

export default function PayrollNewPage() {
  const navigate = useNavigate();
  const ds = useDataSource();
  const invalidate = useInvalidate();
  const { payroll } = useHrSettings();
  const runs = useList('payroll_runs', { orderBy: { field: 'period', direction: 'desc' } });
  const [period, setPeriod] = useState('');
  const [entries, setEntries] = useState<PayrollEntry[]>([]);
  const [saving, setSaving] = useState(false);

  // Pré-remplissage : mois suivant la dernière paie, sinon le mois en cours.
  useEffect(() => {
    if (period || runs.isPending) return;
    const last = runs.data?.[0]?.period;
    setPeriod(last ? shiftPeriod(last, 1) : todayIso().slice(0, 7));
  }, [runs.data, runs.isPending, period]);

  const exists = (runs.data ?? []).some((r) => r.period === period);
  const prepared = useQuery({
    queryKey: ['hr', 'payroll-prepare', period],
    queryFn: () => preparePayroll(ds, period),
    enabled: /^\d{4}-\d{2}$/.test(period) && !exists,
    staleTime: 0,
  });
  useEffect(() => {
    if (prepared.data) setEntries(prepared.data);
  }, [prepared.data]);

  const results = useMemo(
    () => entries.map((e) => ({ entry: e, r: computeEntry(e, payroll) })),
    [entries, payroll],
  );
  const totals = payrollTotals(
    results.map(({ r }) => ({
      gross: r.gross,
      net: r.net,
      employer_charges: r.employer_charges,
      employee_deductions: r.employee_deductions,
    })),
  );
  const warnings = results.flatMap(({ entry, r }) =>
    r.warnings
      .filter((w) => w.includes('négatif'))
      .map((w) => `${fullName(entry.employee)} : ${w}`),
  );

  const patch = (id: string, p: Partial<PayrollEntry>) =>
    setEntries((list) => list.map((e) => (e.employee.id === id ? { ...e, ...p } : e)));

  const submit = async () => {
    if (warnings.length) {
      notify.error(new Error(warnings[0]), 'Paie impossible');
      return;
    }
    setSaving(true);
    try {
      const id = await createPayrollRun(ds, period, entries, payroll);
      await invalidate('payroll_runs', 'payslips', 'payslip_items');
      notify.success(
        'Paie créée (brouillon)',
        `${entries.length} bulletin(s) · net ${formatMoney(totals.net)}`,
      );
      navigate(`/rh/paie/${id}`, { replace: true });
    } catch (e) {
      notify.error(e, 'Impossible de créer la paie');
    } finally {
      setSaving(false);
    }
  };

  const steps: WizardStep[] = [
    {
      id: 'periode',
      title: 'Période',
      description:
        'Les heures sup, absences et remboursements d’avances sont repris automatiquement.',
      validate: () => {
        if (exists) notify.error(new Error('Une paie existe déjà pour ce mois.'));
        return !exists && Boolean(prepared.data?.length);
      },
      content: (
        <div className="flex flex-col gap-4">
          <FormField
            label="Mois de paie"
            required
            error={exists ? 'Une paie existe déjà pour ce mois.' : undefined}
          >
            <Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </FormField>
          {prepared.isFetching ? (
            <LoadingState rows={2} />
          ) : prepared.isError ? (
            <ErrorState error={prepared.error} onRetry={() => void prepared.refetch()} />
          ) : !exists && prepared.data?.length === 0 ? (
            <EmptyState
              title="Aucun employé à payer"
              description="Seuls les employés en poste ayant un contrat actif sont payés."
            />
          ) : (
            !exists && (
              <p className="text-sm text-muted-foreground">
                {formatNumber(prepared.data?.length ?? 0)} employé(s) avec un contrat actif.
              </p>
            )
          )}
        </div>
      ),
    },
    {
      id: 'variables',
      title: 'Éléments variables',
      description: 'Ajustez si besoin : absences non payées, heures sup, primes, retenues.',
      content: (
        <ul className="flex flex-col gap-3">
          {results.map(({ entry: e, r }) => (
            <li key={e.employee.id} className="rounded-control border border-border p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="font-medium">{fullName(e.employee)}</span>
                <span className="num text-sm">
                  Net <strong>{formatMoney(r.net)}</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <FormField label="Absences non payées (j)">
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={e.unpaid_days}
                    onChange={(ev) => patch(e.employee.id, { unpaid_days: n(ev.target.value) })}
                  />
                </FormField>
                <FormField label="Heures sup (h)">
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={e.overtime_hours}
                    onChange={(ev) => patch(e.employee.id, { overtime_hours: n(ev.target.value) })}
                  />
                </FormField>
                <FormField label="Prime de rendement">
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={e.bonuses[0]?.amount || ''}
                    placeholder="0"
                    onChange={(ev) =>
                      patch(e.employee.id, {
                        bonuses: [{ label: 'Prime de rendement', amount: n(ev.target.value) }],
                      })
                    }
                  />
                </FormField>
                <FormField label="Retenue diverse">
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={e.deductions[0]?.amount || ''}
                    placeholder="0"
                    onChange={(ev) =>
                      patch(e.employee.id, {
                        deductions: [{ label: 'Retenue diverse', amount: n(ev.target.value) }],
                      })
                    }
                  />
                </FormField>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Base {formatMoney(e.contract.base_salary)}
                {e.contract.type === 'journalier' && e.contract.daily_rate
                  ? ` · journalier ${formatMoney(e.contract.daily_rate)} × ${e.present_days} j`
                  : ''}
                {r.overtime_amount
                  ? ` · HS ${formatHours(r.overtime_hours)} h = ${formatMoney(r.overtime_amount)}`
                  : ''}
                {e.advances.length ? ` · remboursement ${formatMoney(r.advances_total)}` : ''}
              </p>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'verification',
      title: 'Vérification',
      description: 'La paie est créée en brouillon : vous la validerez ensuite.',
      content: (
        <div className="flex flex-col gap-4">
          <PayrollWarning text={payroll.warning} />
          <dl>
            <InfoRow label="Période">
              <span className="capitalize">
                {period ? formatDate(`${period}-01`, 'month') : '—'}
              </span>
            </InfoRow>
            <InfoRow label="Bulletins">{formatNumber(entries.length)}</InfoRow>
            <InfoRow label="Masse salariale brute">{formatMoney(totals.gross)}</InfoRow>
            <InfoRow label="Retenues salariales">{formatMoney(totals.deductions)}</InfoRow>
            <InfoRow label="Charges patronales">{formatMoney(totals.employer)}</InfoRow>
            <InfoRow label="Net à payer">
              <span className="font-display text-lg text-primary-ink">
                {formatMoney(totals.net)}
              </span>
            </InfoRow>
            <InfoRow label="Coût total employeur">
              {formatMoney(totals.gross + totals.employer)}
            </InfoRow>
          </dl>
          {warnings.length > 0 && (
            <ul role="alert" className="text-sm text-danger">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
  ];

  if (runs.isPending)
    return (
      <Card>
        <LoadingState />
      </Card>
    );
  if (runs.isError)
    return (
      <Card>
        <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />
      </Card>
    );

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        title="Lancer la paie"
        description="Trois étapes : période, éléments variables, vérification."
        icon={Play}
      />
      <Card>
        <CardContent className="pt-5">
          <FormWizard
            steps={steps}
            onSubmit={submit}
            submitLabel="Créer la paie"
            submitting={saving}
            onCancel={() => navigate('/rh/paie')}
          />
        </CardContent>
      </Card>
    </div>
  );
}
