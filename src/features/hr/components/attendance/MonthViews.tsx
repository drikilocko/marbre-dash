import { createColumnHelper } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { DataTable, ErrorState, LoadingState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useList } from '@/data/hooks';
import type { Attendance, Employee } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { useHrLookups, useHrSettings } from '../../hooks/useHr';
import {
  holidayOf,
  isWorkingDay,
  monthDays,
  summarizeAttendance,
  weekdayOf,
  type AttendanceSummary,
} from '../../lib/attendance';
import { ATTENDANCE_CELL, ATTENDANCE_LABELS, fullName } from '../../lib/labels';
import { formatHours, periodBounds, shiftPeriod } from '../../lib/payroll';

export function MonthPicker({
  period,
  onChange,
}: {
  period: string;
  onChange: (p: string) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Mois précédent"
        onClick={() => onChange(shiftPeriod(period, -1))}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-36 text-center font-display font-semibold capitalize">
        {formatDate(`${period}-01`, 'month')}
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Mois suivant"
        onClick={() => onChange(shiftPeriod(period, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

function useMonth(period: string) {
  const { start, end } = periodBounds(period);
  return useList('attendances', { ranges: [{ field: 'work_date', gte: start, lte: end }] });
}

const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Calendrier mensuel : employés × jours, une pastille colorée par pointage. */
export function MonthCalendar({
  period,
  onPeriod,
}: {
  period: string;
  onPeriod: (p: string) => void;
}) {
  const lk = useHrLookups();
  const { workHours, holidays } = useHrSettings();
  const q = useMonth(period);
  const days = monthDays(period);
  const cell = useMemo(() => {
    const m = new Map<string, Attendance>();
    for (const a of q.data ?? []) m.set(`${a.employee_id}|${a.work_date}`, a);
    return m;
  }, [q.data]);

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <MonthPicker period={period} onChange={onPeriod} />
        <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Légende">
          {(Object.keys(ATTENDANCE_LABELS) as Attendance['status'][]).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={cn('h-3 w-3 rounded-sm', ATTENDANCE_CELL[s])} />{' '}
              {ATTENDANCE_LABELS[s]}
            </li>
          ))}
        </ul>
      </div>
      {q.isPending || lk.employees.isPending ? (
        <LoadingState rows={8} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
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
                {days.map((d) => {
                  const off = !isWorkingDay(d, workHours, holidays);
                  return (
                    <th
                      key={d}
                      scope="col"
                      title={holidayOf(d, holidays) ?? undefined}
                      className={cn(
                        'w-7 text-center font-medium',
                        off ? 'text-primary-ink' : 'text-muted-foreground',
                      )}
                    >
                      <span className="block">{DOW[weekdayOf(d)]}</span>
                      <span className="num block">{Number(d.slice(8))}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {lk.active.map((e) => (
                <tr key={e.id}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-40 truncate bg-card px-2 text-left font-normal"
                  >
                    {fullName(e)}
                  </th>
                  {days.map((d) => {
                    const a = cell.get(`${e.id}|${d}`);
                    const off = !isWorkingDay(d, workHours, holidays);
                    if (!a)
                      return (
                        <td
                          key={d}
                          className={cn('h-7 w-7 rounded-sm', off ? 'bg-muted/30' : 'bg-muted/60')}
                        />
                      );
                    return (
                      <td key={d} className="h-7 w-7 p-0">
                        <span
                          className={cn('block h-7 w-7 rounded-sm', ATTENDANCE_CELL[a.status])}
                          role="img"
                          aria-label={`${formatDate(d)} : ${ATTENDANCE_LABELS[a.status]}`}
                          title={`${formatDate(d)} · ${ATTENDANCE_LABELS[a.status]}${a.check_in ? ` · ${a.check_in}` : ''}${a.check_out ? ` → ${a.check_out}` : ''}${a.late_minutes ? ` · retard ${a.late_minutes} min` : ''}`}
                        />
                      </td>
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

type Row = AttendanceSummary & { employee: Employee };
const col = createColumnHelper<Row>();

/** Synthèse du mois : retards, absences, heures supplémentaires (export Excel). */
export function MonthReport({
  period,
  onPeriod,
}: {
  period: string;
  onPeriod: (p: string) => void;
}) {
  const lk = useHrLookups();
  const q = useMonth(period);
  const rows = useMemo<Row[]>(() => {
    const s = summarizeAttendance(q.data ?? []);
    return lk.active.map((employee) => ({
      employee,
      ...(s.get(employee.id) ?? {
        present: 0,
        late: 0,
        absent: 0,
        leave: 0,
        holiday: 0,
        mission: 0,
        late_minutes: 0,
        overtime_minutes: 0,
      }),
    }));
  }, [q.data, lk.active]);
  const columns = useMemo(
    () => [
      col.accessor((r) => fullName(r.employee), {
        id: 'name',
        header: 'Employé',
        meta: { mobile: 'primary' },
      }),
      col.accessor('present', {
        header: 'Jours présents',
        meta: { align: 'right', mobile: 'secondary' },
      }),
      col.accessor('late', { header: 'Retards', meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('late_minutes', {
        header: 'Minutes de retard',
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('absent', { header: 'Absences', meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor('leave', { header: 'Congés', meta: { align: 'right', mobile: 'hidden' } }),
      col.accessor((r) => Math.round((r.overtime_minutes / 60) * 100) / 100, {
        id: 'overtime',
        header: 'Heures sup',
        cell: (c) => `${formatHours(c.getValue())} h`,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [],
  );
  return (
    <div className="flex flex-col gap-3">
      <MonthPicker period={period} onChange={onPeriod} />
      <DataTable
        data={rows}
        columns={columns}
        loading={q.isPending || lk.employees.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        exportFileName={`presences_${period}`}
        initialSort={[{ id: 'late_minutes', desc: true }]}
      />
    </div>
  );
}
