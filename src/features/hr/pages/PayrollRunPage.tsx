import { createColumnHelper } from '@tanstack/react-table';
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  Coins,
  FileSpreadsheet,
  Printer,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  notify,
  PageHeader,
  StatCard,
  useConfirm,
  type PrimaryAction,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDataSource } from '@/data/DataContext';
import { useEntity, useList } from '@/data/hooks';
import type { Payslip, PayslipItem } from '@/domain';
import { exportToExcel } from '@/lib/export';
import { formatDate, formatMoney } from '@/lib/format';
import { deletePayrollRun, markPayrollPaid, validatePayrollRun } from '../api/hrApi';
import { PayrollWarning } from '../components/Bits';
import { PayslipDocument } from '../components/PayslipDocument';
import { PrintPortal, useCompany } from '../components/Print';
import { useHrAccess, useHrLookups, useInvalidate } from '../hooks/useHr';
import { PAYROLL_STATUS_LABELS, PAYROLL_STATUS_TONE } from '../lib/labels';
import { formatHours } from '../lib/payroll';

interface JournalRow extends Payslip {
  name: string;
  matricule: string;
  cnss: number;
  irpp: number;
  other: number;
}
const col = createColumnHelper<JournalRow>();
const money = (v: number) => formatMoney(v, { withCurrency: false });

export default function PayrollRunPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const ds = useDataSource();
  const { session } = useAuth();
  const confirm = useConfirm();
  const invalidate = useInvalidate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const company = useCompany();
  const run = useEntity('payroll_runs', id);
  const slips = useList(
    'payslips',
    { where: { payroll_run_id: id ?? '' } },
    { enabled: Boolean(id) },
  );
  const slipIds = (slips.data ?? []).map((s) => s.id);
  const items = useList(
    'payslip_items',
    { where: { payslip_id: slipIds } },
    { enabled: slipIds.length > 0 },
  );
  const [busy, setBusy] = useState(false);

  const itemsBySlip = useMemo(() => {
    const m = new Map<string, PayslipItem[]>();
    for (const it of items.data ?? []) m.set(it.payslip_id, [...(m.get(it.payslip_id) ?? []), it]);
    return m;
  }, [items.data]);

  const rows = useMemo<JournalRow[]>(
    () =>
      (slips.data ?? [])
        .map((s) => {
          const its = itemsBySlip.get(s.id) ?? [];
          const sumOf = (pred: (i: PayslipItem) => boolean) =>
            its.filter(pred).reduce((t, i) => t + i.amount, 0);
          const e = lk.employeeById.get(s.employee_id);
          return {
            ...s,
            name: e ? `${e.last_name} ${e.first_name}` : '—',
            matricule: e?.matricule ?? '',
            cnss: sumOf((i) => i.kind === 'cotisation_salariale'),
            irpp: sumOf((i) => i.code === 'IRPP'),
            other: sumOf((i) => i.kind === 'retenue' && i.code !== 'IRPP'),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [slips.data, itemsBySlip, lk.employeeById],
  );

  const columns = useMemo(
    () => [
      col.accessor('name', { header: 'Employé', meta: { mobile: 'primary' } }),
      col.accessor('matricule', { header: 'Matricule', meta: { mobile: 'hidden' } }),
      col.accessor('worked_days', { header: 'Jours', meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('overtime_hours', {
        header: 'HS (h)',
        cell: (c) => formatHours(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('gross', {
        header: 'Brut',
        cell: (c) => money(c.getValue()),
        meta: { align: 'right', mobile: 'secondary' },
      }),
      col.accessor('cnss', {
        header: 'CNSS sal.',
        cell: (c) => money(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('irpp', {
        header: 'IRPP',
        cell: (c) => money(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('other', {
        header: 'Autres retenues',
        cell: (c) => money(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('net', {
        header: 'Net',
        cell: (c) => <span className="font-semibold">{money(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      col.accessor('employer_charges', {
        header: 'Charges pat.',
        cell: (c) => money(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
    ],
    [],
  );

  if (run.isPending)
    return (
      <Card>
        <LoadingState rows={8} />
      </Card>
    );
  if (run.isError)
    return (
      <Card>
        <ErrorState error={run.error} onRetry={() => void run.refetch()} />
      </Card>
    );
  const r = run.data;
  if (!r)
    return (
      <Card>
        <EmptyState
          icon={Coins}
          title="Paie introuvable"
          action={
            <Button variant="outline" onClick={() => navigate('/rh/paie')}>
              <ArrowLeft /> Retour
            </Button>
          }
        />
      </Card>
    );

  const monthLabel = formatDate(`${r.period}-01`, 'month');
  const act = async (fn: () => Promise<void>, message: string) => {
    setBusy(true);
    try {
      await fn();
      await invalidate('payroll_runs', 'payslips', 'advances_loans');
      notify.success(message);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };

  const validate = async () => {
    const ok = await confirm({
      title: `Valider la paie de ${monthLabel} ?`,
      description: 'Les bulletins seront figés et les remboursements d’avances imputés.',
      confirmLabel: 'Valider la paie',
    });
    if (ok) await act(() => validatePayrollRun(ds, r.id, session?.user.id ?? null), 'Paie validée');
  };
  const pay = async () => {
    const ok = await confirm({
      title: `Marquer la paie de ${monthLabel} comme payée ?`,
      confirmLabel: 'Marquer payée',
    });
    if (ok) await act(() => markPayrollPaid(ds, r.id), 'Paie marquée payée');
  };
  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer ce brouillon de paie ?',
      description: 'Vous pourrez annuler juste après.',
      destructive: true,
      confirmLabel: 'Supprimer',
    });
    if (!ok) return;
    try {
      const undo = await deletePayrollRun(ds, r.id);
      await invalidate('payroll_runs', 'payslips');
      notify.undoable(
        'Brouillon supprimé',
        () => void undo().then(() => invalidate('payroll_runs', 'payslips')),
      );
      navigate('/rh/paie', { replace: true });
    } catch (e) {
      notify.error(e);
    }
  };

  const exportJournal = async () => {
    try {
      await exportToExcel(
        rows,
        [
          { header: 'Matricule', value: (x) => x.matricule },
          { header: 'Employé', value: (x) => x.name },
          { header: 'Jours', value: (x) => x.worked_days },
          { header: 'Heures sup', value: (x) => x.overtime_hours },
          { header: 'Salaire de base', value: (x) => x.base_salary },
          { header: 'Brut', value: (x) => x.gross },
          { header: 'CNSS salariale', value: (x) => x.cnss },
          { header: 'IRPP', value: (x) => x.irpp },
          { header: 'Autres retenues', value: (x) => x.other },
          { header: 'Net à payer', value: (x) => x.net },
          { header: 'Charges patronales', value: (x) => x.employer_charges },
        ],
        `journal_paie_${r.period}`,
        `Paie ${r.period}`,
      );
      notify.success('Journal de paie exporté');
    } catch (e) {
      notify.error(e, "Échec de l'export");
    }
  };

  /** Écritures de paie (comptes SYSCOHADA proposés, à valider par le comptable). */
  const exportAccounting = async () => {
    const sum = (k: keyof JournalRow) => rows.reduce((t, x) => t + Number(x[k] ?? 0), 0);
    const date = r.run_date ?? `${r.period}-28`;
    const lines = [
      {
        compte: '661',
        libelle: 'Rémunérations directes versées au personnel',
        debit: sum('gross'),
        credit: 0,
      },
      {
        compte: '664',
        libelle: 'Charges sociales (CNSS patronale)',
        debit: sum('employer_charges'),
        credit: 0,
      },
      {
        compte: '431',
        libelle: 'Sécurité sociale (CNSS salariale + patronale)',
        debit: 0,
        credit: sum('cnss') + sum('employer_charges'),
      },
      {
        compte: '447',
        libelle: 'État, impôts retenus à la source (IRPP)',
        debit: 0,
        credit: sum('irpp'),
      },
      {
        compte: '421',
        libelle: 'Personnel, avances et acomptes / retenues',
        debit: 0,
        credit: sum('other'),
      },
      {
        compte: '422',
        libelle: 'Personnel, rémunérations dues (net)',
        debit: 0,
        credit: sum('net'),
      },
    ];
    try {
      await exportToExcel(
        lines,
        [
          { header: 'Date', value: () => date },
          { header: 'Journal', value: () => 'PAIE' },
          { header: 'Compte', value: (l) => l.compte },
          { header: 'Libellé', value: (l) => `${l.libelle} — ${r.period}` },
          { header: 'Débit', value: (l) => l.debit || '' },
          { header: 'Crédit', value: (l) => l.credit || '' },
        ],
        `ecritures_paie_${r.period}`,
        'Écritures',
      );
      notify.success(
        'Écritures exportées',
        'Comptes proposés à faire valider par votre comptable.',
      );
    } catch (e) {
      notify.error(e, "Échec de l'export");
    }
  };

  const primary: PrimaryAction =
    r.status === 'brouillon'
      ? {
          label: 'Valider la paie',
          icon: BadgeCheck,
          onClick: () => void validate(),
          permission: 'hr.payroll.validate',
          loading: busy,
        }
      : r.status === 'valide'
        ? {
            label: 'Marquer payée',
            icon: Banknote,
            onClick: () => void pay(),
            permission: 'hr.payroll.validate',
            loading: busy,
          }
        : { label: 'Imprimer les bulletins', icon: Printer, onClick: () => window.print() };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Paie de ${monthLabel}`}
        description={
          <Badge tone={PAYROLL_STATUS_TONE[r.status]}>{PAYROLL_STATUS_LABELS[r.status]}</Badge>
        }
        icon={Coins}
        primaryAction={primary}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/rh/paie')}>
              <ArrowLeft /> Paies
            </Button>
            {r.status !== 'paye' && (
              <Button variant="outline" onClick={() => window.print()} disabled={!rows.length}>
                <Printer /> Bulletins
              </Button>
            )}
            {access.exportPayroll && (
              <>
                <Button
                  variant="outline"
                  onClick={() => void exportJournal()}
                  disabled={!rows.length}
                >
                  <FileSpreadsheet /> Journal
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void exportAccounting()}
                  disabled={!rows.length}
                >
                  <FileSpreadsheet /> Écritures
                </Button>
              </>
            )}
            {r.status === 'brouillon' && access.runPayroll && (
              <Button
                variant="ghost"
                onClick={() => void remove()}
                aria-label="Supprimer le brouillon"
              >
                <Trash2 />
              </Button>
            )}
          </>
        }
      />
      <PayrollWarning />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Brut" value={formatMoney(r.total_gross, { compact: true })} />
        <StatCard label="Net à payer" value={formatMoney(r.total_net, { compact: true })} />
        <StatCard
          label="Charges patronales"
          value={formatMoney(r.total_employer_charges, { compact: true })}
        />
        <StatCard
          label="Coût employeur"
          value={formatMoney(r.total_gross + r.total_employer_charges, { compact: true })}
        />
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={slips.isPending || (items.isPending && slipIds.length > 0)}
        error={slips.error ?? items.error}
        onRetry={() => {
          void slips.refetch();
          void items.refetch();
        }}
        onRowClick={(s) => navigate(`/rh/paie/bulletins/${s.id}`)}
        searchPlaceholder="Chercher un employé…"
        exportFileName={`journal_paie_${r.period}`}
        pageSize={50}
        emptyState={<EmptyState title="Aucun bulletin dans cette paie" />}
      />
      <PrintPortal>
        {rows.map((s) => (
          <div key={s.id} className="hr-print-page p-2">
            <PayslipDocument
              company={company}
              period={r.period}
              slip={s}
              items={itemsBySlip.get(s.id) ?? []}
              employee={lk.employeeById.get(s.employee_id)}
              positionTitle={lk.positionTitle(lk.employeeById.get(s.employee_id)?.position_id)}
              departmentName={lk.departmentName(lk.employeeById.get(s.employee_id)?.department_id)}
            />
          </div>
        ))}
      </PrintPortal>
    </div>
  );
}
