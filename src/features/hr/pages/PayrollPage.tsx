import { createColumnHelper } from '@tanstack/react-table';
import { Coins, HandCoins, Landmark, Play, Plus, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Can } from '@/auth/Can';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import type { AdvanceLoan, PayrollRun } from '@/domain';
import { formatDate, formatMoney } from '@/lib/format';
import { PayrollWarning } from '../components/Bits';
import { AdvanceDialog } from '../components/employee/ActivityTabs';
import { PayrollSettingsForm } from '../components/PayrollSettingsForm';
import { useHrLookups, useHrSettings } from '../hooks/useHr';
import { PAYROLL_STATUS_LABELS, PAYROLL_STATUS_TONE } from '../lib/labels';

const runCol = createColumnHelper<PayrollRun>();
const advCol = createColumnHelper<AdvanceLoan>();

export default function PayrollPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const lk = useHrLookups();
  const { payroll } = useHrSettings();
  const runs = useList('payroll_runs', { orderBy: { field: 'period', direction: 'desc' } });
  const advances = useList('advances_loans', {
    orderBy: { field: 'granted_at', direction: 'desc' },
  });
  const [advOpen, setAdvOpen] = useState(false);
  const tab = params.get('onglet') ?? 'paies';
  const last = runs.data?.[0];
  const prev = runs.data?.[1];
  const delta = (a?: number, b?: number) => (a && b ? ((a - b) / b) * 100 : null);
  const trend = [...(runs.data ?? [])]
    .slice(0, 12)
    .reverse()
    .map((r) => r.total_gross);
  const outstanding = (advances.data ?? [])
    .filter((a) => a.status === 'en_cours')
    .reduce((s, a) => s + a.remaining, 0);

  const runColumns = useMemo(
    () => [
      runCol.accessor('period', {
        header: 'Période',
        cell: (c) => (
          <span className="font-medium capitalize">
            {formatDate(`${c.getValue()}-01`, 'month')}
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      runCol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={PAYROLL_STATUS_TONE[c.getValue()]}>
            {PAYROLL_STATUS_LABELS[c.getValue()]}
          </Badge>
        ),
        meta: { mobile: 'secondary', exportValue: (r) => PAYROLL_STATUS_LABELS[r.status] },
      }),
      runCol.accessor('total_gross', {
        header: 'Brut',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      runCol.accessor('total_employer_charges', {
        header: 'Charges patronales',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      runCol.accessor('total_net', {
        header: 'Net à payer',
        cell: (c) => <span className="font-semibold">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      runCol.accessor('run_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
    ],
    [],
  );
  const advColumns = useMemo(
    () => [
      advCol.accessor((a) => lk.name(a.employee_id), {
        id: 'employee',
        header: 'Employé',
        meta: { mobile: 'primary' },
      }),
      advCol.accessor('type', {
        header: 'Type',
        cell: (c) => (c.getValue() === 'pret' ? 'Prêt' : 'Avance'),
        meta: { mobile: 'secondary' },
      }),
      advCol.accessor('amount', {
        header: 'Montant',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      advCol.accessor('monthly_deduction', {
        header: 'Retenue / mois',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      advCol.accessor('remaining', {
        header: 'Restant dû',
        cell: (c) => <span className="font-semibold">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      advCol.accessor('granted_at', {
        header: 'Accordé le',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      advCol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={c.getValue() === 'en_cours' ? 'warning' : 'neutral'}>
            {c.getValue() === 'en_cours'
              ? 'En cours'
              : c.getValue() === 'solde'
                ? 'Soldé'
                : 'Annulé'}
          </Badge>
        ),
        meta: { mobile: 'hidden' },
      }),
    ],
    [lk],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Paie"
        description="Paies mensuelles, bulletins, journal, avances et barème."
        icon={Coins}
        primaryAction={{
          label: 'Lancer la paie',
          icon: Play,
          onClick: () => navigate('/rh/paie/nouvelle'),
          permission: 'hr.payroll.create',
        }}
      />
      <PayrollWarning text={payroll.warning} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Masse salariale brute"
          value={formatMoney(last?.total_gross ?? 0, { compact: true })}
          hint={last ? formatDate(`${last.period}-01`, 'month') : undefined}
          delta={delta(last?.total_gross, prev?.total_gross)}
          higherIsBetter={false}
          trend={trend}
          icon={Wallet}
          loading={runs.isPending}
        />
        <StatCard
          label="Net versé"
          value={formatMoney(last?.total_net ?? 0, { compact: true })}
          icon={HandCoins}
          loading={runs.isPending}
        />
        <StatCard
          label="Charges patronales"
          value={formatMoney(last?.total_employer_charges ?? 0, { compact: true })}
          icon={Landmark}
          loading={runs.isPending}
        />
        <StatCard
          label="Avances restant dues"
          value={formatMoney(outstanding, { compact: true })}
          icon={Coins}
          loading={advances.isPending}
          onClick={() => setParams({ onglet: 'avances' }, { replace: true })}
        />
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams({ onglet: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="paies">Paies mensuelles</TabsTrigger>
          <TabsTrigger value="avances">Avances & prêts</TabsTrigger>
          <TabsTrigger value="bareme">Barème</TabsTrigger>
        </TabsList>
        <TabsContent value="paies">
          <DataTable
            data={runs.data}
            columns={runColumns}
            loading={runs.isPending}
            error={runs.error}
            onRetry={() => void runs.refetch()}
            onRowClick={(r) => navigate(`/rh/paie/${r.id}`)}
            exportFileName="paies"
            searchable={false}
            emptyState={
              <EmptyState
                icon={Coins}
                title="Aucune paie"
                description="Lancez la première paie : les heures sup et absences sont reprises des présences."
                action={
                  <Can I="hr.payroll.create">
                    <Button onClick={() => navigate('/rh/paie/nouvelle')}>
                      <Play /> Lancer la paie
                    </Button>
                  </Can>
                }
              />
            }
          />
        </TabsContent>
        <TabsContent value="avances" className="flex flex-col gap-3">
          <Can I="hr.payroll.create">
            <Button variant="outline" className="self-start" onClick={() => setAdvOpen(true)}>
              <Plus /> Accorder une avance ou un prêt
            </Button>
          </Can>
          <DataTable
            data={advances.data}
            columns={advColumns}
            loading={advances.isPending}
            error={advances.error}
            onRetry={() => void advances.refetch()}
            onRowClick={(a) => navigate(`/rh/employes/${a.employee_id}?onglet=paie`)}
            exportFileName="avances_prets"
            emptyState={<EmptyState icon={HandCoins} title="Aucune avance ni prêt" />}
          />
        </TabsContent>
        <TabsContent value="bareme">
          <PayrollSettingsForm />
        </TabsContent>
      </Tabs>
      <AdvanceDialog open={advOpen} onOpenChange={setAdvOpen} />
    </div>
  );
}
