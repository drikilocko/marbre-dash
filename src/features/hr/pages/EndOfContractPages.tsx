import { ArrowLeft, Award, LogOut, Printer, ScrollText, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  notify,
  PageHeader,
  useConfirm,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useDataSource } from '@/data/DataContext';
import { useEntity, useList } from '@/data/hooks';
import type { Employee } from '@/domain';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import { PayrollWarning } from '../components/Bits';
import { DocumentHeader, PrintPortal, useCompany } from '../components/Print';
import { useHrAccess, useHrLookups, useHrSettings, useInvalidate } from '../hooks/useHr';
import { computeFinalSettlement, seniority } from '../lib/endOfContract';
import { fullName } from '../lib/labels';
import { countLeaveDays, leaveBalance } from '../lib/leave';

function useEmployeePage(render: (e: Employee) => ReactNode) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const q = useEntity('employees', id);
  if (q.isPending)
    return (
      <Card>
        <LoadingState rows={8} />
      </Card>
    );
  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Card>
    );
  if (!q.data)
    return (
      <Card>
        <EmptyState
          icon={UserRound}
          title="Employé introuvable"
          action={
            <Button variant="outline" onClick={() => navigate('/rh/employes')}>
              <ArrowLeft /> Annuaire
            </Button>
          }
        />
      </Card>
    );
  return render(q.data);
}

/** Enregistre la sortie : statut « sorti » et clôture des contrats actifs si autorisé. */
function useRegisterExit() {
  const ds = useDataSource();
  const confirm = useConfirm();
  const invalidate = useInvalidate();
  const access = useHrAccess();
  return async (e: Employee, exitDate: string) => {
    const ok = await confirm({
      title: `Enregistrer la sortie de ${fullName(e)} ?`,
      description: `Date de sortie : ${formatDate(exitDate, 'long')}. Le dossier reste consultable.`,
      confirmLabel: 'Enregistrer la sortie',
      destructive: true,
    });
    if (!ok) return;
    try {
      const previous = e.status;
      await ds.repo('employees').update(e.id, { status: 'sorti' });
      if (access.editContract) {
        const active = await ds
          .repo('contracts')
          .list({ where: { employee_id: e.id, status: 'actif' } });
        for (const c of active)
          await ds.repo('contracts').update(c.id, { status: 'termine', end_date: exitDate });
      }
      await invalidate('employees', 'contracts');
      notify.undoable(
        `${fullName(e)} est sorti(e) des effectifs`,
        () =>
          void ds
            .repo('employees')
            .update(e.id, { status: previous })
            .then(() => invalidate('employees')),
      );
    } catch (err) {
      notify.error(err);
    }
  };
}

export function CertificatePage() {
  const company = useCompany();
  const lk = useHrLookups();
  const access = useHrAccess();
  const navigate = useNavigate();
  const registerExit = useRegisterExit();
  const [exitDate, setExitDate] = useState(todayIso());
  return useEmployeePage((e) => {
    const she = e.gender === 'F';
    const doc = (
      <article className="flex flex-col gap-8 text-base leading-relaxed">
        <DocumentHeader company={company} title="Certificat de travail" />
        <p>
          Nous soussignés, <strong>{company.name}</strong>
          {company.address ? `, ${company.address}` : ''}, certifions que{' '}
          <strong>
            {she ? 'Madame' : 'Monsieur'} {fullName(e)}
          </strong>
          {e.birth_date ? `, né${she ? 'e' : ''} le ${formatDate(e.birth_date, 'long')}` : ''}
          {e.cnss_number
            ? `, immatriculé${she ? 'e' : ''} à la CNSS sous le n° ${e.cnss_number}`
            : ''}
          , a été employé{she ? 'e' : ''} dans notre entreprise du{' '}
          <strong>{formatDate(e.hire_date, 'long')}</strong> au{' '}
          <strong>{formatDate(exitDate, 'long')}</strong>, soit {seniority(e.hire_date, exitDate)},
          en qualité de <strong>{lk.positionTitle(e.position_id)}</strong>.
        </p>
        <p>
          {she ? 'Elle' : 'Il'} nous quitte libre de tout engagement. Le présent certificat lui est
          délivré pour servir et valoir ce que de droit.
        </p>
        <div className="mt-6 flex justify-between gap-6 text-sm">
          <p>Fait à Lomé, le {formatDate(todayIso(), 'long')}</p>
          <div className="min-w-56 border-t border-border pt-2 text-center">
            La Direction
            <br />
            <span className="text-muted-foreground">(signature et cachet)</span>
          </div>
        </div>
      </article>
    );
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <PageHeader
          title="Certificat de travail"
          description={fullName(e)}
          icon={Award}
          primaryAction={{ label: 'Imprimer', icon: Printer, onClick: () => window.print() }}
          actions={
            <Button variant="ghost" onClick={() => navigate(`/rh/employes/${e.id}?onglet=contrat`)}>
              <ArrowLeft /> Dossier
            </Button>
          }
        />
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
          <FormField label="Date de sortie" className="sm:w-56">
            <Input
              type="date"
              value={exitDate}
              min={e.hire_date}
              onChange={(ev) => setExitDate(ev.target.value)}
            />
          </FormField>
          {access.updateEmployee && e.status !== 'sorti' && (
            <Button variant="outline" onClick={() => void registerExit(e, exitDate)}>
              <LogOut /> Enregistrer la sortie
            </Button>
          )}
        </Card>
        <Card className="p-6 md:p-10">{doc}</Card>
        <PrintPortal>
          <div className="p-6">{doc}</div>
        </PrintPortal>
      </div>
    );
  });
}

const num = (v: string) => Math.max(0, Number(v.replace(',', '.')) || 0);

export function SettlementPage() {
  const company = useCompany();
  const lk = useHrLookups();
  const navigate = useNavigate();
  const access = useHrAccess();
  const registerExit = useRegisterExit();
  const { id } = useParams<{ id: string }>();
  const { payroll, holidays, workHours, leaves: leaveSettings } = useHrSettings();
  const [exitDate, setExitDate] = useState(todayIso());
  const [notice, setNotice] = useState('');
  const [severance, setSeverance] = useState('');
  const [other, setOther] = useState('');
  const [overrides, setOverrides] = useState<{ days?: string; leave?: string }>({});
  const contracts = useList(
    'contracts',
    { where: { employee_id: id ?? '' }, orderBy: { field: 'start_date', direction: 'desc' } },
    { enabled: Boolean(id) },
  );
  const balances = useList(
    'leave_balances',
    { where: { employee_id: id ?? '', year: Number(exitDate.slice(0, 4)) } },
    { enabled: Boolean(id) },
  );
  const advances = useList(
    'advances_loans',
    { where: { employee_id: id ?? '', status: 'en_cours' } },
    { enabled: Boolean(id) && access.viewPayroll },
  );

  return useEmployeePage((e) => {
    if (contracts.isPending)
      return (
        <Card>
          <LoadingState rows={6} />
        </Card>
      );
    const contract = contracts.data?.[0];
    if (!contract)
      return (
        <Card>
          <EmptyState
            icon={ScrollText}
            title="Aucun contrat"
            description="Ajoutez le contrat de l’employé pour calculer le solde."
          />
        </Card>
      );
    const autoDays = countLeaveDays(`${exitDate.slice(0, 7)}-01`, exitDate, holidays, {
      count_saturday: workHours.saturday,
    });
    const autoLeave = Math.max(
      0,
      leaveBalance(balances.data?.[0], 0, leaveSettings.annual_days).available,
    );
    const days = overrides.days !== undefined ? num(overrides.days) : autoDays;
    const leaveDays = overrides.leave !== undefined ? num(overrides.leave) : autoLeave;
    const outstanding = (advances.data ?? []).reduce((s, a) => s + a.remaining, 0);
    const result = computeFinalSettlement({
      base_salary: contract.base_salary,
      working_days_per_month: payroll.working_days_per_month,
      days_worked_last_month: days,
      leave_days_remaining: leaveDays,
      notice_indemnity: num(notice),
      severance_indemnity: num(severance),
      other_due: num(other),
      outstanding_advances: outstanding,
    });
    const doc = (
      <article className="flex flex-col gap-5 text-sm">
        <DocumentHeader company={company} title="Solde de tout compte" subtitle={fullName(e)} />
        <p>
          {fullName(e)} · matricule {e.matricule} · {lk.positionTitle(e.position_id)} · entré(e) le{' '}
          {formatDate(e.hire_date)} · sortie le {formatDate(exitDate)} (
          {seniority(e.hire_date, exitDate)}).
        </p>
        <table className="w-full border-collapse">
          <tbody>
            {result.lines.map((l) => (
              <tr key={l.label} className="border-b border-border/60">
                <td className="py-2">{l.label}</td>
                <td className="num py-2 text-right">
                  {l.kind === 'retenue' ? '− ' : ''}
                  {formatMoney(l.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3 font-semibold">Net à verser</td>
              <td className="num pt-3 text-right font-display text-lg font-bold text-primary-ink">
                {formatMoney(result.total)}
              </td>
            </tr>
          </tfoot>
        </table>
        <p className="text-xs text-muted-foreground">
          Base journalière : {formatMoney(result.daily_rate)} (salaire de base ÷{' '}
          {payroll.working_days_per_month} jours). Montants bruts indicatifs, avant cotisations
          éventuelles, à valider par le comptable.
        </p>
        <p>
          Je soussigné(e) {fullName(e)} reconnais avoir reçu la somme de{' '}
          <strong>{formatMoney(result.total)}</strong> pour solde de tout compte.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-8 text-xs text-muted-foreground">
          <p className="border-t border-border pt-2">
            L’employeur — Lomé, le {formatDate(todayIso())}
          </p>
          <p className="border-t border-border pt-2">
            Le salarié (« bon pour solde de tout compte »)
          </p>
        </div>
      </article>
    );
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <PageHeader
          title="Solde de tout compte"
          description={fullName(e)}
          icon={ScrollText}
          primaryAction={{ label: 'Imprimer', icon: Printer, onClick: () => window.print() }}
          actions={
            <Button variant="ghost" onClick={() => navigate(`/rh/employes/${e.id}?onglet=contrat`)}>
              <ArrowLeft /> Dossier
            </Button>
          }
        />
        <PayrollWarning text="Les indemnités de préavis et de licenciement dépendent du motif, de l’ancienneté et de la convention collective : saisissez-les après validation." />
        <Card>
          <CardHeader>
            <CardTitle>Éléments du calcul</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Date de sortie">
              <Input
                type="date"
                value={exitDate}
                min={e.hire_date}
                onChange={(ev) => setExitDate(ev.target.value)}
              />
            </FormField>
            <FormField label="Jours travaillés du mois" hint={`Calculé : ${autoDays} j`}>
              <Input
                type="number"
                value={overrides.days ?? autoDays}
                onChange={(ev) => setOverrides({ ...overrides, days: ev.target.value })}
              />
            </FormField>
            <FormField label="Congés acquis non pris (j)" hint={`Solde : ${autoLeave} j`}>
              <Input
                type="number"
                value={overrides.leave ?? autoLeave}
                onChange={(ev) => setOverrides({ ...overrides, leave: ev.target.value })}
              />
            </FormField>
            <FormField label="Indemnité de préavis">
              <Input
                type="number"
                value={notice}
                placeholder="0"
                onChange={(ev) => setNotice(ev.target.value)}
                end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
              />
            </FormField>
            <FormField label="Indemnité de licenciement / fin de CDD">
              <Input
                type="number"
                value={severance}
                placeholder="0"
                onChange={(ev) => setSeverance(ev.target.value)}
                end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
              />
            </FormField>
            <FormField label="Autres sommes dues">
              <Input
                type="number"
                value={other}
                placeholder="0"
                onChange={(ev) => setOther(ev.target.value)}
                end={<span className="pr-3 text-xs text-muted-foreground">FCFA</span>}
              />
            </FormField>
            {access.updateEmployee && e.status !== 'sorti' && (
              <div className="sm:col-span-2 lg:col-span-3">
                <Button variant="outline" onClick={() => void registerExit(e, exitDate)}>
                  <LogOut /> Enregistrer la sortie
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="p-6 md:p-10">{doc}</Card>
        <PrintPortal>
          <div className="p-6">{doc}</div>
        </PrintPortal>
      </div>
    );
  });
}
