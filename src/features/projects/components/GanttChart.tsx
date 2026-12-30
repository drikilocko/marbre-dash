import { useMemo } from 'react';
import type { Installation, Project } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatPercent } from '@/lib/format';
import { addDays, daysBetween, ganttBar, isProjectLate } from '../api/planning';

/**
 * Diagramme de Gantt léger (CSS pur, sans bibliothèque) :
 * barre = période prévue, remplissage = avancement, losange = pose planifiée.
 */
export function GanttChart({
  projects,
  installations,
  from,
  days,
  today,
  clientName,
  onSelect,
}: {
  projects: Project[];
  installations: Installation[];
  from: string;
  days: number;
  today: string;
  clientName: (id: string) => string;
  onSelect: (p: Project) => void;
}) {
  const ticks = useMemo(() => {
    const out: { left: number; label: string }[] = [];
    const step = days <= 35 ? 7 : days <= 100 ? 14 : 30;
    for (let d = 0; d < days; d += step)
      out.push({ left: (d / days) * 100, label: formatDate(addDays(from, d), 'dayMonth') });
    return out;
  }, [from, days]);
  const todayLeft = (daysBetween(from, today) / days) * 100;
  const posesByProject = useMemo(() => {
    const m = new Map<string, Installation[]>();
    for (const i of installations) m.set(i.project_id, [...(m.get(i.project_id) ?? []), i]);
    return m;
  }, [installations]);

  const rows = projects
    .map((p) => ({ p, bar: ganttBar(p.id, p.planned_start, p.planned_end, from, days) }))
    .filter((r) => r.bar !== null);

  if (!rows.length)
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Aucun projet planifié sur cette période.</p>;

  return (
    <div className="scrollbar-thin overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="flex border-b border-border text-xs text-muted-foreground">
          <div className="w-60 shrink-0 px-3 py-2 font-medium uppercase tracking-wide">Projet</div>
          <div className="relative h-8 flex-1">
            {ticks.map((t) => (
              <span key={t.left} className="num absolute top-2 -translate-x-1/2 whitespace-nowrap" style={{ left: `${t.left}%` }}>
                {t.label}
              </span>
            ))}
          </div>
        </div>
        <ul>
          {rows.map(({ p, bar }) => {
            const late = isProjectLate(p, today);
            const poses = posesByProject.get(p.id) ?? [];
            return (
              <li key={p.id} className="flex border-b border-border/50 last:border-0">
                <button
                  type="button"
                  onClick={() => onSelect(p)}
                  className="w-60 shrink-0 truncate px-3 py-2 text-left text-sm hover:text-primary-ink"
                  title={p.name}
                >
                  <span className="num block text-xs text-muted-foreground">{p.code}</span>
                  <span className="block truncate font-medium">{clientName(p.client_id)}</span>
                </button>
                <div className="relative min-h-12 flex-1">
                  {ticks.map((t) => (
                    <span key={t.left} className="absolute inset-y-0 w-px bg-border/40" style={{ left: `${t.left}%` }} aria-hidden />
                  ))}
                  {todayLeft >= 0 && todayLeft <= 100 && (
                    <span className="absolute inset-y-0 w-0.5 bg-primary/70" style={{ left: `${todayLeft}%` }} aria-hidden />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(p)}
                    title={`${p.name} · ${formatDate(p.planned_start)} → ${formatDate(p.planned_end)} · ${formatPercent(p.progress, 0)}`}
                    aria-label={`${p.code} ${p.name}, avancement ${formatPercent(p.progress, 0)}${late ? ', en retard' : ''}`}
                    className={cn(
                      'absolute top-1/2 h-6 -translate-y-1/2 overflow-hidden rounded-[4px] border bg-primary/15 text-left transition-shadow hover:shadow-glow',
                      late ? 'border-danger' : 'border-primary/60',
                      bar!.clippedStart && 'rounded-l-none',
                      bar!.clippedEnd && 'rounded-r-none',
                    )}
                    style={{ left: `${bar!.left}%`, width: `${bar!.width}%` }}
                  >
                    <span
                      className={cn('block h-full', p.status === 'termine' ? 'bg-success/70' : late ? 'bg-danger/60' : 'bg-primary/70')}
                      style={{ width: `${p.progress}%` }}
                    />
                  </button>
                  {poses.map((i) => {
                    const left = ((daysBetween(from, i.scheduled_date) + 0.5) / days) * 100;
                    if (left < 0 || left > 100) return null;
                    return (
                      <span
                        key={i.id}
                        title={`Pose le ${formatDate(i.scheduled_date)}`}
                        className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-background bg-info"
                        style={{ left: `${left}%` }}
                      />
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center gap-4 px-3 py-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[3px] border border-primary/60 bg-primary/70" /> Avancement</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[3px] border border-danger bg-danger/60" /> En retard</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rotate-45 bg-info" /> Pose</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-primary/70" /> Aujourd’hui</span>
        </div>
      </div>
    </div>
  );
}
