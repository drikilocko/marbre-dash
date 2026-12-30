import { createColumnHelper } from '@tanstack/react-table';
import { Check, Plane, Plus, RefreshCw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  notify,
  PageHeader,
  useConfirm,
} from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDataSource } from '@/data/DataContext';
import { useList } from '@/data/hooks';
import type { Employee, Leave } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, todayIso } from '@/lib/format';
import { decideLeave } from '../api/hrApi';
import { MonthPicker } from '../components/attendance/MonthViews';
import { LeaveRequestDialog } from '../components/LeaveRequestDialog';
import { useHrAccess, useHrLookups, useHrSettings, useInvalidate } from '../hooks/useHr';
import { holidayOf, monthDays, weekdayOf } from '../lib/attendance';
import { fullName, LEAVE_STATUS_LABELS, LEAVE_STATUS_TONE, LEAVE_TYPE_LABELS } from '../lib/labels';
import { acquiredForYear, consumesBalance, formatDays, leaveBalance } from '../lib/leave';
import { periodBounds } from '../lib/payroll';

const leaveCol = createColumnHelper<Leave>();
type BalanceRow = {
  employee: Employee;
  acquired: number;
  carried_over: number;
  taken: number;
  pending: number;
  available: number;
  missing: boolean;
};
const balCol = createColumnHelper<BalanceRow>();

export default function LeavesPage() {
  const navigate = useNavigate();
  const ds = useDataSource();
  const { session } = useAuth();
  const invalidate = useInvalidate();
  const confirm = useConfirm();
  const access = useHrAccess();
  const lk = useHrLookups();
  const { leaves: settings, holidays } = useHrSettings();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [period, setPeriod] = useState(todayIso().slice(0, 7));
  const year = Number(todayIso().slice(0, 4));

  // Raccourci Ctrl+K « Demande de congé » : /rh/conges?nouveau=1
  useEffect(() => {
    if (params.get('nouveau') !== '1') return;
    if (access.requestLeave) setOpen(true);
    const next = new URLSearchParams(params);
    next.delete('nouveau');
    setParams(next, { replace: true });
  }, [params, setParams, access.requestLeave]);

  const leaves = useList('leaves', { orderBy: { field: 'start_date', direction: 'desc' } });
  const balances = useList('leave_balances', { where: { year } });
  const pendingList = useMemo(
    () =>
      (leaves.data ?? [])
        .filter((l) => l.status === 'en_attente')
        .sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [leaves.data],
  );
  const requested = params.get('onglet');
  const tab =
    requested && (requested !== 'valider' || access.validateLeave)
      ? requested
      : pendingList.length && access.validateLeave
        ? 'valider'
        : 'demandes';

  const pendingByEmployee = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of pendingList)
      if (consumesBalance(l.type)) m.set(l.employee_id, (m.get(l.employee_id) ?? 0) + l.days);
    return m;
  }, [pendingList]);

  const balanceRows = useMemo<BalanceRow[]>(() => {
    const byEmp = new Map((balances.data ?? []).map((b) => [b.employee_id, b]));
    return lk.active.map((employee) => {
      const b = byEmp.get(employee.id);
      const v = leaveBalance(
        b,
        pendingByEmployee.get(employee.id) ?? 0,
        acquiredForYear(employee.hire_date, year, settings.annual_days),
      );
      return { employee, ...v, missing: !b };
    });
  }, [balances.data, lk.active, pendingByEmployee, settings.annual_days, year]);

  const decide = async (l: Leave, decision: 'approuve' | 'refuse' | 'annule') => {
    if (decision !== 'approuve') {
      const ok = await confirm({
        title: decision === 'refuse' ? 'Refuser cette demande ?' : 'Annuler ce congé ?',
        description: `${lk.name(l.employee_id)} · ${formatDate(l.start_date)} → ${formatDate(l.end_date)}`,
        confirmLabel: decision === 'refuse' ? 'Refuser' : 'Annuler le congé',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(l.id);
    try {
      await decideLeave(ds, l, decision, session?.user.id ?? null, settings);
      await invalidate('leaves', 'leave_balances', 'employees');
      notify.success(
        decision === 'approuve'
          ? 'Congé approuvé'
          : decision === 'refuse'
            ? 'Demande refusée'
            : 'Congé annulé',
        lk.name(l.employee_id),
      );
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  };

  const initBalances = async () => {
    setBusy('init');
    try {
      const missing = balanceRows.filter((r) => r.missing);
      const prev = await ds.repo('leave_balances').list({ where: { year: year - 1 } });
      await ds.repo('leave_balances').createMany(
        missing.map((r) => {
          const p = prev.find((b) => b.employee_id === r.employee.id);
          return {
            employee_id: r.employee.id,
            year,
            acquired: acquiredForYear(r.employee.hire_date, year, settings.annual_days),
            taken: 0,
            carried_over: p ? Math.max(0, p.acquired + p.carried_over - p.taken) : 0,
          };
        }),
      );
      await invalidate('leave_balances');
      notify.success(
        'Soldes initialisés',
        `${missing.length} employé(s) · ${settings.annual_days} j/an`,
      );
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  };

  const leaveColumns = useMemo(
    () => [
      leaveCol.accessor((l) => lk.name(l.employee_id), {
        id: 'employee',
        header: 'Employé',
        meta: { mobile: 'primary' },
      }),
      leaveCol.accessor((l) => LEAVE_TYPE_LABELS[l.type], {
        id: 'type',
        header: 'Type',
        meta: { mobile: 'hidden' },
      }),
      leaveCol.accessor('start_date', {
        header: 'Période',
        cell: (c) => `${formatDate(c.getValue())} → ${formatDate(c.row.original.end_date)}`,
        meta: { mobile: 'secondary', exportValue: (l) => `${l.start_date} → ${l.end_date}` },
      }),
      leaveCol.accessor('days', {
        header: 'Jours',
        cell: (c) => formatDays(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      leaveCol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={LEAVE_STATUS_TONE[c.getValue()]}>{LEAVE_STATUS_LABELS[c.getValue()]}</Badge>
        ),
        meta: { mobile: 'trailing', exportValue: (l) => LEAVE_STATUS_LABELS[l.status] },
      }),
      leaveCol.display({
        id: 'actions',
        header: '',
        cell: (c) => {
          const l = c.row.original;
          if (
            !access.validateLeave ||
            (l.status !== 'approuve' && l.status !== 'en_attente') ||
            l.end_date < todayIso()
          )
            return null;
          return (
            <Button
              variant="ghost"
              size="sm"
              loading={busy === l.id}
              onClick={(e) => {
                e.stopPropagation();
                void decide(l, 'annule');
              }}
            >
              Annuler
            </Button>
          );
        },
        meta: { mobile: 'hidden' },
      }),
    ],
    // decide est recréé à chaque rendu ; busy suffit à rafraîchir les cellules.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lk, access.validateLeave, busy],
  );

  const balanceColumns = useMemo(
    () => [
      balCol.accessor((r) => fullName(r.employee), {
        id: 'employee',
        header: 'Employé',
        meta: { mobile: 'primary' },
      }),
      balCol.accessor('acquired', {
        header: 'Acquis',
        cell: (c) => formatDays(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      balCol.accessor('carried_over', {
        header: 'Report',
        cell: (c) => formatDays(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      balCol.accessor('taken', {
        header: 'Pris',
        cell: (c) => formatDays(c.getValue()),
        meta: { align: 'right', mobile: 'secondary' },
      }),
      balCol.accessor('pending', {
        header: 'En attente',
        cell: (c) => formatDays(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      balCol.accessor('available', {
        header: 'Disponible',
        cell: (c) => (
          <span className={cn('font-semibold', c.getValue() < 0 && 'text-danger')}>
            {formatDays(c.getValue())}
          </span>
        ),
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [],
  );

  const missingCount = balanceRows.filter((r) => r.missing).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Congés"
        description="Demandes, validation, soldes et planning de l’équipe."
        icon={Plane}
        primaryAction={{
          label: 'Demande de congé',
          icon: Plus,
          onClick: () => setOpen(true),
          permission: 'hr.leaves.create',
        }}
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ onglet: v }, { replace: true })}>
        <TabsList>
          {access.validateLeave && (
            <TabsTrigger value="valider">
              À valider{' '}
              {pendingList.length > 0 && <Badge tone="warning">{pendingList.length}</Badge>}
            </TabsTrigger>
          )}
          <TabsTrigger value="demandes">Toutes les demandes</TabsTrigger>
          <TabsTrigger value="soldes">Soldes {year}</TabsTrigger>
          <TabsTrigger value="planning">Planning</TabsTrigger>
        </TabsList>

        {access.validateLeave && (
          <TabsContent value="valider">
            {leaves.isPending ? (
              <Card>
                <LoadingState />
              </Card>
            ) : leaves.isError ? (
              <Card>
                <ErrorState error={leaves.error} onRetry={() => void leaves.refetch()} />
              </Card>
            ) : pendingList.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Check}
                  title="Rien à valider"
                  description="Toutes les demandes ont été traitées."
                />
              </Card>
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {pendingList.map((l) => {
                  const row = balanceRows.find((r) => r.employee.id === l.employee_id);
                  const after = row ? row.available - (consumesBalance(l.type) ? l.days : 0) : null;
                  return (
                    <li key={l.id}>
                      <Card className="flex flex-col gap-3 p-4">
                        <button
                          type="button"
                          className="flex items-center gap-3 text-left"
                          onClick={() => navigate(`/rh/employes/${l.employee_id}?onglet=conges`)}
                        >
                          <Avatar name={lk.name(l.employee_id)} className="h-11 w-11" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {lk.name(l.employee_id)}
                            </span>
                            <span className="block text-sm text-muted-foreground">
                              {LEAVE_TYPE_LABELS[l.type]} · {formatDays(l.days)}
                            </span>
                          </span>
                        </button>
                        <p className="text-sm">
                          Du <strong>{formatDate(l.start_date, 'medium')}</strong> au{' '}
                          <strong>{formatDate(l.end_date, 'medium')}</strong>
                          {l.reason && <span className="text-muted-foreground"> · {l.reason}</span>}
                        </p>
                        {after !== null && consumesBalance(l.type) && (
                          <p
                            className={cn(
                              'text-xs',
                              after < 0 ? 'text-danger' : 'text-muted-foreground',
                            )}
                          >
                            Solde après validation : {formatDays(after)}
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            variant="outline"
                            size="lg"
                            disabled={busy === l.id}
                            onClick={() => void decide(l, 'refuse')}
                          >
                            <X /> Refuser
                          </Button>
                          <Button
                            variant="success"
                            size="lg"
                            loading={busy === l.id}
                            onClick={() => void decide(l, 'approuve')}
                          >
                            <Check /> Approuver
                          </Button>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
          </TabsContent>
        )}

        <TabsContent value="demandes">
          <DataTable
            data={leaves.data}
            columns={leaveColumns}
            loading={leaves.isPending}
            error={leaves.error}
            onRetry={() => void leaves.refetch()}
            onRowClick={(l) => navigate(`/rh/employes/${l.employee_id}?onglet=conges`)}
            exportFileName="conges"
            emptyState={
              <EmptyState
                icon={Plane}
                title="Aucune demande"
                action={
                  access.requestLeave ? (
                    <Button onClick={() => setOpen(true)}>
                      <Plus /> Demande de congé
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="soldes" className="flex flex-col gap-3">
          {access.validateLeave && missingCount > 0 && (
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">
                {missingCount} employé(s) sans solde enregistré pour {year} (droits calculés à{' '}
                {settings.annual_days} j/an, report du solde {year - 1}).
              </p>
              <Button
                variant="outline"
                loading={busy === 'init'}
                onClick={() => void initBalances()}
              >
                <RefreshCw /> Initialiser les soldes
              </Button>
            </Card>
          )}
          <DataTable
            data={balanceRows}
            columns={balanceColumns}
            loading={balances.isPending || lk.employees.isPending}
            error={balances.error}
            onRetry={() => void balances.refetch()}
            onRowClick={(r) => navigate(`/rh/employes/${r.employee.id}?onglet=conges`)}
            exportFileName={`soldes_conges_${year}`}
          />
        </TabsContent>

        <TabsContent value="planning">
          <LeavePlanning
            period={period}
            onPeriod={setPeriod}
            leaves={leaves.data ?? []}
            loading={leaves.isPending}
            holidays={holidays}
            name={lk.name}
          />
        </TabsContent>
      </Tabs>
      <LeaveRequestDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

/** Planning d'équipe : barres de congés sur le mois (approuvés pleins, en attente hachurés). */
function LeavePlanning({
  period,
  onPeriod,
  leaves,
  loading,
  holidays,
  name,
}: {
  period: string;
  onPeriod: (p: string) => void;
  leaves: Leave[];
  loading: boolean;
  holidays: Parameters<typeof holidayOf>[1];
  name: (id: string) => string;
}) {
  const { start, end } = periodBounds(period);
  const days = monthDays(period);
  const inMonth = leaves.filter(
    (l) =>
      (l.status === 'approuve' || l.status === 'en_attente') &&
      l.start_date <= end &&
      l.end_date >= start,
  );
  const employees = [...new Set(inMonth.map((l) => l.employee_id))].sort((a, b) =>
    name(a).localeCompare(name(b)),
  );
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker period={period} onChange={onPeriod} />
        <div className="flex gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-info/70" /> Approuvé
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-warning bg-warning/30" /> En attente
          </span>
        </div>
      </div>
      {loading ? (
        <LoadingState rows={4} />
      ) : employees.length === 0 ? (
        <EmptyState icon={Plane} title="Personne en congé ce mois-ci" />
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 min-w-40 bg-card px-2 text-left font-medium text-muted-foreground"
                >
                  Employé
                </th>
                {days.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className={cn(
                      'num w-7 text-center font-medium',
                      weekdayOf(d) === 0 || holidayOf(d, holidays)
                        ? 'text-primary-ink'
                        : 'text-muted-foreground',
                    )}
                  >
                    {Number(d.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map((id) => (
                <tr key={id}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-40 truncate bg-card px-2 text-left font-normal"
                  >
                    {name(id)}
                  </th>
                  {days.map((d) => {
                    const l = inMonth.find(
                      (x) => x.employee_id === id && x.start_date <= d && x.end_date >= d,
                    );
                    return (
                      <td
                        key={d}
                        title={
                          l
                            ? `${LEAVE_TYPE_LABELS[l.type]} · ${LEAVE_STATUS_LABELS[l.status]}`
                            : undefined
                        }
                        className={cn(
                          'h-7 w-7 rounded-sm',
                          !l
                            ? 'bg-muted/40'
                            : l.status === 'approuve'
                              ? 'bg-info/70'
                              : 'border border-warning bg-warning/30',
                        )}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
