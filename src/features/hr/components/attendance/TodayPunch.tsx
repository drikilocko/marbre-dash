import { LogIn, LogOut, Search, UserX } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { EmptyState, ErrorState, LoadingState, notify, StatCard } from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDataSource } from '@/data/DataContext';
import { useList } from '@/data/hooks';
import { normalizeText } from '@/data/shared';
import type { Attendance, Employee } from '@/domain';
import { formatDate, formatNumber, todayIso } from '@/lib/format';
import { markAbsent, punchIn, punchOut } from '../../api/hrApi';
import { useHrAccess, useHrLookups, useHrSettings, useInvalidate } from '../../hooks/useHr';
import { holidayOf, isWorkingDay, parseBadge } from '../../lib/attendance';
import { ATTENDANCE_LABELS, ATTENDANCE_TONE, fullName } from '../../lib/labels';
import { formatHours } from '../../lib/payroll';
import { QrScanner } from '../QrScanner';

/** Pointage du jour : une ligne par employé, gros boutons Entrée / Sortie, ou badge QR. */
export function TodayPunch() {
  const ds = useDataSource();
  const invalidate = useInvalidate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const { workHours, holidays } = useHrSettings();
  const today = todayIso();
  const att = useList('attendances', { where: { work_date: today } });
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const byEmployee = useMemo(
    () => new Map((att.data ?? []).map((a) => [a.employee_id, a])),
    [att.data],
  );
  const holiday = holidayOf(today, holidays);
  const working = isWorkingDay(today, workHours, holidays);

  const run = useCallback(
    async (
      employee: Employee,
      action: 'in' | 'out' | 'absent',
      source: Attendance['source'] = 'manuel',
    ) => {
      setBusy(employee.id);
      try {
        const current =
          byEmployee.get(employee.id) ??
          (
            await ds
              .repo('attendances')
              .list({ where: { employee_id: employee.id, work_date: today }, limit: 1 })
          )[0];
        if (action === 'in') {
          const r = await punchIn(ds, employee.id, workHours, source);
          notify.success(
            `Entrée · ${fullName(employee)}`,
            r.status === 'retard'
              ? `${r.check_in} — retard de ${r.late_minutes} min`
              : `${r.check_in} — à l’heure`,
          );
        } else if (action === 'out' && current) {
          const r = await punchOut(ds, current, workHours);
          notify.success(
            `Sortie · ${fullName(employee)}`,
            r.overtime_minutes
              ? `${r.check_out} — ${formatHours(r.overtime_minutes / 60)} h sup`
              : `${r.check_out}`,
          );
        } else if (action === 'absent') {
          await markAbsent(ds, employee.id, today);
          notify.info(`${fullName(employee)} marqué absent`);
        }
        await invalidate('attendances');
      } catch (e) {
        notify.error(e, 'Pointage impossible');
      } finally {
        setBusy(null);
      }
    },
    [byEmployee, ds, invalidate, today, workHours],
  );

  const onCode = useCallback(
    (raw: string) => {
      const code = parseBadge(raw);
      const e = lk.active.find(
        (x) =>
          x.qr_code.toUpperCase() === code ||
          x.matricule.toUpperCase() === code ||
          `EMP:${x.matricule}`.toUpperCase() === code,
      );
      if (!e)
        return void notify.error(
          new Error(`Aucun employé pour le badge « ${raw.trim()} ».`),
          'Badge inconnu',
        );
      const a = byEmployee.get(e.id);
      void run(e, a?.check_in && !a.check_out ? 'out' : 'in', 'qr');
    },
    [lk.active, byEmployee, run],
  );

  const list = useMemo(() => {
    const q = normalizeText(search);
    return lk.active.filter(
      (e) => !q || normalizeText(`${e.first_name} ${e.last_name} ${e.matricule}`).includes(q),
    );
  }, [lk.active, search]);

  const rows = att.data ?? [];
  const present = rows.filter((a) => a.status === 'present' || a.status === 'retard').length;
  const late = rows.filter((a) => a.status === 'retard').length;
  const absent = rows.filter((a) => a.status === 'absent').length;
  const notYet = lk.active.filter(
    (e) => !byEmployee.get(e.id)?.check_in && byEmployee.get(e.id)?.status !== 'absent',
  ).length;

  if (att.isPending || lk.employees.isPending)
    return (
      <Card>
        <LoadingState rows={8} />
      </Card>
    );
  if (att.isError || lk.employees.isError)
    return (
      <Card>
        <ErrorState
          error={att.error ?? lk.employees.error}
          onRetry={() => {
            void att.refetch();
            void lk.employees.refetch();
          }}
        />
      </Card>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Présents" value={formatNumber(present)} />
        <StatCard label="En retard" value={formatNumber(late)} />
        <StatCard label="Absents" value={formatNumber(absent)} />
        <StatCard label="Pas encore pointé" value={formatNumber(notYet)} />
      </div>

      {!working && (
        <div className="rounded-control border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary-ink">
          {holiday ? `Jour férié : ${holiday}.` : 'Jour non travaillé.'} Le pointage reste possible
          (heures exceptionnelles).
        </div>
      )}

      {access.punch && (
        <Card className="p-4">
          <p className="mb-2 text-sm font-medium">
            Pointage par badge — {formatDate(today, 'long')}
          </p>
          <QrScanner onCode={onCode} busy={busy !== null} />
        </Card>
      )}

      <Input
        icon={Search}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Chercher un employé…"
        aria-label="Chercher un employé"
      />

      {list.length === 0 ? (
        <Card>
          <EmptyState
            title="Aucun employé"
            description={
              search ? `Rien ne correspond à « ${search} ».` : 'Ajoutez des employés pour pointer.'
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {list.map((e) => {
            const a = byEmployee.get(e.id);
            const isBusy = busy === e.id;
            return (
              <li key={e.id}>
                <Card className="flex items-center gap-3 p-3">
                  <Avatar name={fullName(e)} src={e.photo_url} className="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{fullName(e)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a?.check_in ? `Entrée ${a.check_in}` : lk.positionTitle(e.position_id)}
                      {a?.check_out ? ` · Sortie ${a.check_out}` : ''}
                      {a?.overtime_minutes
                        ? ` · ${formatHours(a.overtime_minutes / 60)} h sup`
                        : ''}
                    </p>
                    {a && (
                      <Badge tone={ATTENDANCE_TONE[a.status]} className="mt-1">
                        {ATTENDANCE_LABELS[a.status]}
                        {a.late_minutes ? ` · ${a.late_minutes} min` : ''}
                      </Badge>
                    )}
                  </div>
                  {access.punch && (
                    <div className="flex shrink-0 gap-2">
                      {!a?.check_in && a?.status !== 'conge' && (
                        <>
                          {a?.status !== 'absent' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Marquer ${fullName(e)} absent`}
                              title="Absent"
                              disabled={isBusy}
                              onClick={() => void run(e, 'absent')}
                            >
                              <UserX />
                            </Button>
                          )}
                          <Button
                            variant="success"
                            size="lg"
                            className="min-w-28"
                            loading={isBusy}
                            onClick={() => void run(e, 'in')}
                          >
                            <LogIn /> Entrée
                          </Button>
                        </>
                      )}
                      {a?.check_in && !a.check_out && (
                        <Button
                          variant="outline"
                          size="lg"
                          className="min-w-28"
                          loading={isBusy}
                          onClick={() => void run(e, 'out')}
                        >
                          <LogOut /> Sortie
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
