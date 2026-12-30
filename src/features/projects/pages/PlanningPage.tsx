import { CalendarPlus, CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList } from '@/data/hooks';
import type { Project } from '@/domain';
import { formatDate, todayIso } from '@/lib/format';
import { addDays, shiftMonth, startOfWeek } from '../api/planning';
import { GanttChart } from '../components/GanttChart';
import { InstallationFormSheet } from '../components/InstallationFormSheet';
import { PoseCalendar } from '../components/PoseCalendar';
import { useLookups } from '../hooks/useLookups';

const WINDOWS = [
  { days: 42, label: '6 semaines' },
  { days: 91, label: '3 mois' },
  { days: 182, label: '6 mois' },
];

export default function PlanningPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayIso();
  const canCreate = usePermission('projects.create');
  const projects = useList('projects', { orderBy: { field: 'planned_start' } });
  const installations = useList('installations');
  const lookups = useLookups();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [windowDays, setWindowDays] = useState(91);
  const [from, setFrom] = useState(startOfWeek(addDays(today, -14)));
  const [sheetDate, setSheetDate] = useState<string | undefined>();
  const sheetOpen = params.get('nouveau') === '1';
  const setSheet = (open: boolean, date?: string) => {
    setSheetDate(date);
    const next = new URLSearchParams(params);
    if (open) next.set('nouveau', '1');
    else next.delete('nouveau');
    setParams(next, { replace: true });
  };

  const projectById = useMemo(() => new Map((projects.data ?? []).map((p) => [p.id, p])), [projects.data]);
  const ganttProjects = useMemo(
    () => (projects.data ?? []).filter((p: Project) => p.status !== 'annule'),
    [projects.data],
  );

  const loading = projects.isPending || installations.isPending;
  const error = projects.error ?? installations.error;
  const retry = () => {
    void projects.refetch();
    void installations.refetch();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Planning de pose"
        description="Calendrier des poses, équipes, véhicules et Gantt des chantiers."
        icon={CalendarRange}
        primaryAction={{ label: 'Planifier une pose', icon: CalendarPlus, onClick: () => setSheet(true), permission: 'projects.create' }}
      />
      <Tabs defaultValue="calendrier" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="calendrier">Calendrier des poses</TabsTrigger>
          <TabsTrigger value="gantt">Gantt des projets</TabsTrigger>
        </TabsList>

        <TabsContent value="calendrier">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border p-3">
              <Button variant="ghost" size="icon-sm" aria-label="Mois précédent" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
                <ChevronLeft />
              </Button>
              <div className="flex items-center gap-2">
                <span className="font-display font-semibold capitalize">{formatDate(`${month}-01`, 'month')}</span>
                {month !== today.slice(0, 7) && (
                  <Button variant="outline" size="sm" onClick={() => setMonth(today.slice(0, 7))}>
                    Aujourd’hui
                  </Button>
                )}
              </div>
              <Button variant="ghost" size="icon-sm" aria-label="Mois suivant" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
                <ChevronRight />
              </Button>
            </div>
            {loading ? (
              <LoadingState rows={6} />
            ) : error ? (
              <ErrorState error={error} onRetry={retry} />
            ) : (
              <PoseCalendar
                month={month}
                installations={installations.data ?? []}
                projectById={projectById}
                today={today}
                employeeLabel={lookups.employeeLabel}
                onSelect={(i) => navigate(`/planning/poses/${i.id}`)}
                onCreate={(d) => setSheet(true, d)}
                canCreate={canCreate}
              />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="gantt">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label="Période précédente" onClick={() => setFrom((f) => addDays(f, -Math.round(windowDays / 3)))}>
                  <ChevronLeft />
                </Button>
                <span className="num text-sm">
                  {formatDate(from, 'medium')} → {formatDate(addDays(from, windowDays - 1), 'medium')}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="Période suivante" onClick={() => setFrom((f) => addDays(f, Math.round(windowDays / 3)))}>
                  <ChevronRight />
                </Button>
              </div>
              <div className="flex gap-1" role="group" aria-label="Durée affichée">
                {WINDOWS.map((w) => (
                  <Button key={w.days} size="sm" variant={windowDays === w.days ? 'secondary' : 'ghost'} aria-pressed={windowDays === w.days} onClick={() => setWindowDays(w.days)}>
                    {w.label}
                  </Button>
                ))}
              </div>
            </div>
            {loading ? (
              <LoadingState rows={6} />
            ) : error ? (
              <ErrorState error={error} onRetry={retry} />
            ) : (
              <GanttChart
                projects={ganttProjects}
                installations={installations.data ?? []}
                from={from}
                days={windowDays}
                today={today}
                clientName={lookups.clientName}
                onSelect={(p) => navigate(`/projets/${p.id}`)}
              />
            )}
          </Card>
        </TabsContent>
      </Tabs>
      <InstallationFormSheet open={sheetOpen} onOpenChange={(o) => setSheet(o)} date={sheetDate} />
    </div>
  );
}
