import { createColumnHelper } from '@tanstack/react-table';
import { AlarmClock, FolderKanban, FolderPlus, Hammer, TrendingUp, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, PageHeader, StatCard } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useList } from '@/data/hooks';
import { PROJECT_STATUS_LABELS, PROJECT_TYPE_LABELS, type Project } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, formatNumber, formatPercent, todayIso } from '@/lib/format';
import { addDays, isProjectLate, OPEN_PROJECT_STATUSES, startOfWeek } from '../api/planning';
import { computeProfitability, summarizeProfitability } from '../api/profitability';
import { ProjectFormSheet } from '../components/ProjectFormSheet';
import { ProjectStatusBadge } from '../components/StatusBadges';
import { useLookups } from '../hooks/useLookups';

type Filter = 'actifs' | 'retard' | 'termines' | 'tous';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'actifs', label: 'En cours' },
  { id: 'retard', label: 'En retard' },
  { id: 'termines', label: 'Terminés' },
  { id: 'tous', label: 'Tous' },
];

const col = createColumnHelper<Project>();

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const canCosts = can('costs.view');
  const today = todayIso();
  const projects = useList('projects', { orderBy: { field: 'planned_start', direction: 'desc' } });
  const weekStart = startOfWeek(today);
  const poses = useList('installations', {
    ranges: [{ field: 'scheduled_date', gte: weekStart, lte: addDays(weekStart, 6) }],
  });
  const lookups = useLookups();
  const [filter, setFilter] = useState<Filter>('actifs');
  const sheetOpen = params.get('nouveau') === '1';
  const setSheet = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set('nouveau', '1');
    else next.delete('nouveau');
    setParams(next, { replace: true });
  };

  const all = useMemo(() => projects.data ?? [], [projects.data]);
  const open = OPEN_PROJECT_STATUSES as readonly string[];
  const rows = useMemo(() => {
    switch (filter) {
      case 'actifs':
        return all.filter((p) => open.includes(p.status));
      case 'retard':
        return all.filter((p) => isProjectLate(p, today));
      case 'termines':
        return all.filter((p) => p.status === 'termine');
      default:
        return all;
    }
  }, [all, filter, today, open]);

  const stats = useMemo(() => {
    const active = all.filter((p) => open.includes(p.status));
    const late = all.filter((p) => isProjectLate(p, today));
    const done = all.filter((p) => p.status === 'termine');
    const summary = summarizeProfitability(done.map((p) => computeProfitability(p)));
    return { active: active.length, late: late.length, summary };
  }, [all, today, open]);

  const columns = useMemo(() => {
    const cols = [
      col.accessor('code', {
        header: 'N°',
        cell: (c) => <span className="num font-medium">{c.getValue()}</span>,
        meta: { mobile: 'hidden' },
      }),
      col.accessor((p) => `${p.name} ${lookups.clientName(p.client_id)}`, {
        id: 'name',
        header: 'Projet',
        cell: (c) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{c.row.original.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {lookups.clientName(c.row.original.client_id)} · {c.row.original.code}
            </span>
          </span>
        ),
        meta: { mobile: 'primary', label: 'Projet', exportValue: (p) => p.name },
      }),
      col.accessor((p) => lookups.clientName(p.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'hidden' },
        enableHiding: true,
      }),
      col.accessor((p) => PROJECT_TYPE_LABELS[p.type], {
        id: 'type',
        header: 'Type',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => <ProjectStatusBadge status={c.getValue()} late={isProjectLate(c.row.original, today)} />,
        meta: { mobile: 'secondary', exportValue: (p) => PROJECT_STATUS_LABELS[p.status] },
      }),
      col.accessor((p) => lookups.employeeLabel(p.manager_id), {
        id: 'manager',
        header: 'Responsable',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('planned_end', {
        header: 'Fin prévue',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('progress', {
        header: 'Avancement',
        cell: (c) => (
          <span className="flex items-center gap-2">
            <Progress value={c.getValue()} className="w-20" tone={c.getValue() === 100 ? 'success' : 'gold'} />
            <span className="num text-xs">{formatPercent(c.getValue(), 0)}</span>
          </span>
        ),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('sale_amount', {
        header: 'Montant HT',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'trailing' },
      }),
      canCosts
        ? col.accessor((p) => computeProfitability(p).marginRate ?? 0, {
          id: 'margin',
          header: 'Marge',
          cell: (c) => {
            const r = computeProfitability(c.row.original);
            return (
              <span className={cn('num', r.margin < 0 ? 'text-danger' : r.status === 'faible' ? 'text-warning' : 'text-success')}>
                {formatPercent(r.marginRate)}
              </span>
            );
          },
          meta: { align: 'right', mobile: 'hidden', exportValue: (p) => computeProfitability(p).margin },
          })
        : null,
    ];
    return cols.filter((c) => c !== null);
  }, [lookups, today, canCosts]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Projets & chantiers"
        description="Chaque commande devient un projet, suivi jusqu’à la réception."
        icon={FolderKanban}
        primaryAction={{ label: 'Nouveau projet', icon: FolderPlus, onClick: () => setSheet(true), permission: 'projects.create' }}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Projets en cours" value={formatNumber(stats.active)} icon={Hammer} loading={projects.isPending} onClick={() => setFilter('actifs')} />
        <StatCard
          label="En retard"
          value={formatNumber(stats.late)}
          icon={AlarmClock}
          loading={projects.isPending}
          onClick={() => setFilter('retard')}
          hint={stats.late ? 'fin prévue dépassée' : 'aucun retard'}
        />
        <StatCard label="Poses cette semaine" value={formatNumber(poses.data?.length ?? 0)} icon={Truck} loading={poses.isPending} onClick={() => navigate('/planning')} />
        {canCosts ? (
          <StatCard
            label="Marge projets terminés"
            value={formatPercent(stats.summary.marginRate)}
            icon={TrendingUp}
            loading={projects.isPending}
            hint={`${formatNumber(stats.summary.losses)} à perte`}
          />
        ) : (
          <StatCard label="Projets terminés" value={formatNumber(all.filter((p) => p.status === 'termine').length)} icon={TrendingUp} loading={projects.isPending} />
        )}
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={projects.isPending}
        error={projects.error}
        onRetry={() => void projects.refetch()}
        onRowClick={(p) => navigate(`/projets/${p.id}`)}
        exportFileName="projets"
        searchPlaceholder="Rechercher un projet, un client…"
        toolbar={
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrer les projets">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'secondary' : 'ghost'}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
        }
        emptyState={
          <EmptyState
            icon={FolderKanban}
            title={filter === 'retard' ? 'Aucun projet en retard' : 'Aucun projet'}
            description={filter === 'retard' ? 'Tous les chantiers sont dans les temps.' : 'Créez un projet à partir d’une commande.'}
            action={
              can('projects.create') && filter !== 'retard' ? (
                <Button variant="outline" onClick={() => setSheet(true)}>
                  <FolderPlus /> Nouveau projet
                </Button>
              ) : undefined
            }
          />
        }
      />

      <ProjectFormSheet open={sheetOpen} onOpenChange={setSheet} onSaved={(p) => navigate(`/projets/${p.id}`)} />
    </div>
  );
}
