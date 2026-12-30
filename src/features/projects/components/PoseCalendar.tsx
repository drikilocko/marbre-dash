import { Plus, Truck, Users } from 'lucide-react';
import { useMemo } from 'react';
import type { Installation, Project } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { monthGrid } from '../api/planning';
import { InstallationStatusBadge } from './StatusBadges';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const CHIP_TONE: Record<Installation['status'], string> = {
  planifiee: 'border-info/40 bg-info/10 text-info',
  en_cours: 'border-primary/40 bg-primary/15 text-primary-ink',
  terminee: 'border-success/40 bg-success/10 text-success',
  reportee: 'border-warning/40 bg-warning/10 text-warning',
};

/** Calendrier mensuel des poses (grille sur ordinateur, agenda sur téléphone). */
export function PoseCalendar({
  month,
  installations,
  projectById,
  today,
  employeeLabel,
  onSelect,
  onCreate,
  canCreate,
}: {
  month: string;
  installations: Installation[];
  projectById: Map<string, Project>;
  today: string;
  employeeLabel: (id: string | null) => string;
  onSelect: (i: Installation) => void;
  onCreate: (date: string) => void;
  canCreate: boolean;
}) {
  const cells = useMemo(() => monthGrid(month), [month]);
  const byDay = useMemo(() => {
    const m = new Map<string, Installation[]>();
    for (const i of installations) m.set(i.scheduled_date, [...(m.get(i.scheduled_date) ?? []), i]);
    for (const list of m.values()) list.sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
    return m;
  }, [installations]);
  const agenda = cells.filter((d) => d.startsWith(month) && byDay.has(d));

  return (
    <>
      {/* Ordinateur / tablette : grille */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 border-b border-border text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d) => {
            const inMonth = d.startsWith(month);
            const list = byDay.get(d) ?? [];
            return (
              <div
                key={d}
                className={cn(
                  'group relative min-h-28 border-b border-r border-border/50 p-1.5',
                  !inMonth && 'bg-muted/20 text-muted-foreground/60',
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'num inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs',
                      d === today && 'bg-primary font-semibold text-primary-foreground',
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onCreate(d)}
                      aria-label={`Planifier une pose le ${formatDate(d, 'long')}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground opacity-0 transition-opacity hover:bg-accent focus:opacity-100 group-hover:opacity-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <ul className="mt-1 flex flex-col gap-1">
                  {list.slice(0, 3).map((i) => {
                    const p = projectById.get(i.project_id);
                    return (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(i)}
                          className={cn('w-full truncate rounded-[4px] border px-1.5 py-0.5 text-left text-[11px]', CHIP_TONE[i.status])}
                          title={`${p?.code ?? ''} ${p?.name ?? ''} · ${i.vehicle ?? ''}`}
                        >
                          <span className="num">{i.start_time ?? ''}</span> {p?.code ?? 'Projet'}
                        </button>
                      </li>
                    );
                  })}
                  {list.length > 3 && (
                    <li className="px-1 text-[11px] text-muted-foreground">+{list.length - 3} autre(s)</li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {/* Téléphone : agenda */}
      <div className="md:hidden">
        {agenda.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">Aucune pose ce mois-ci.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {agenda.map((d) => (
              <li key={d} className="px-4 py-3">
                <p className={cn('mb-2 text-xs font-semibold uppercase tracking-wide', d === today ? 'text-primary-ink' : 'text-muted-foreground')}>
                  {formatDate(d, 'long')}
                </p>
                <ul className="flex flex-col gap-2">
                  {(byDay.get(d) ?? []).map((i) => {
                    const p = projectById.get(i.project_id);
                    return (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(i)}
                          className="flex min-h-14 w-full flex-col gap-1 rounded-control border border-border p-3 text-left"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">
                              <span className="num">{i.start_time}</span> · {p?.name ?? 'Projet'}
                            </span>
                            <InstallationStatusBadge status={i.status} />
                          </span>
                          <span className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{employeeLabel(i.team_lead_id)} +{i.team_member_ids.length}</span>
                            {i.vehicle && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{i.vehicle}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
