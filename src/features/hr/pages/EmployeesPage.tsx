import { createColumnHelper } from '@tanstack/react-table';
import {
  CalendarClock,
  LayoutGrid,
  List,
  Phone,
  Plane,
  Plus,
  Search,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
} from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { normalizeText } from '@/data/shared';
import { useCount } from '@/data/hooks';
import { CONTRACT_TYPE_LABELS, type Employee } from '@/domain';
import { formatDate, formatNumber, todayIso } from '@/lib/format';
import { Segmented } from '../components/Bits';
import { useHrAccess, useHrLookups } from '../hooks/useHr';
import { addDays } from '../lib/attendance';
import { EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUS_TONE, fullName } from '../lib/labels';

const col = createColumnHelper<Employee>();
const ALL = 'all';

export default function EmployeesPage() {
  const navigate = useNavigate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const today = todayIso();
  const [view, setView] = useState<'cards' | 'list'>('cards');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState(ALL);
  const [status, setStatus] = useState<string>('presents');

  const presentToday = useCount('attendances', {
    where: { work_date: today, status: ['present', 'retard'] },
  });
  const contractsEnding = useCount(
    'contracts',
    {
      where: { status: 'actif' },
      ranges: [{ field: 'end_date', gte: today, lte: addDays(today, 30) }],
    },
    { enabled: access.viewSalary },
  );

  const all = lk.employees.data;
  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return (all ?? []).filter((e) => {
      if (status === 'presents' ? e.status === 'sorti' : status !== ALL && e.status !== status)
        return false;
      if (dept !== ALL && e.department_id !== dept) return false;
      if (!q) return true;
      return normalizeText(
        `${e.first_name} ${e.last_name} ${e.matricule} ${e.phone} ${lk.positionTitle(e.position_id)}`,
      ).includes(q);
    });
  }, [all, search, dept, status, lk]);

  const columns = useMemo(
    () => [
      col.accessor((e) => fullName(e), {
        id: 'name',
        header: 'Employé',
        cell: (c) => (
          <span className="flex items-center gap-3">
            <Avatar name={c.getValue()} src={c.row.original.photo_url} className="h-8 w-8" />
            <span>
              <span className="block font-medium">{c.getValue()}</span>
              <span className="block text-xs text-muted-foreground">
                {c.row.original.matricule}
              </span>
            </span>
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor((e) => lk.positionTitle(e.position_id), {
        id: 'position',
        header: 'Poste',
        meta: { mobile: 'secondary' },
      }),
      col.accessor((e) => lk.departmentName(e.department_id), {
        id: 'department',
        header: 'Département',
        meta: { mobile: 'hidden' },
      }),
      col.accessor((e) => CONTRACT_TYPE_LABELS[e.contract_type], {
        id: 'contract',
        header: 'Contrat',
        meta: { mobile: 'hidden' },
      }),
      col.accessor('hire_date', {
        header: 'Embauche',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('phone', { header: 'Téléphone', meta: { mobile: 'hidden' } }),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={EMPLOYEE_STATUS_TONE[c.getValue()]}>
            {EMPLOYEE_STATUS_LABELS[c.getValue()]}
          </Badge>
        ),
        meta: { mobile: 'trailing', exportValue: (e) => EMPLOYEE_STATUS_LABELS[e.status] },
      }),
    ],
    [lk],
  );

  const active = (all ?? []).filter((e) => e.status !== 'sorti');
  const onLeave = active.filter((e) => e.status === 'en_conge').length;
  const goNew = () => navigate('/rh/employes/nouveau');

  const empty = (
    <EmptyState
      icon={UserRound}
      title={all?.length ? 'Aucun employé ne correspond' : 'Aucun employé'}
      description={
        all?.length ? 'Modifiez la recherche ou les filtres.' : 'Créez le premier dossier employé.'
      }
      action={
        all?.length ? (
          <Button
            variant="outline"
            onClick={() => {
              setSearch('');
              setDept(ALL);
              setStatus('presents');
            }}
          >
            Effacer les filtres
          </Button>
        ) : access.createEmployee ? (
          <Button onClick={goNew}>
            <Plus /> Nouvel employé
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Employés"
        description="Annuaire du personnel, dossiers et contrats."
        icon={UserRound}
        primaryAction={{
          label: 'Nouvel employé',
          icon: Plus,
          onClick: goNew,
          permission: 'hr.employees.create',
        }}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Effectif"
          value={formatNumber(active.length)}
          icon={UserRound}
          loading={lk.employees.isPending}
        />
        <StatCard
          label="Présents aujourd'hui"
          value={formatNumber(presentToday.data ?? 0)}
          icon={UserCheck}
          loading={presentToday.isPending}
          onClick={() => navigate('/rh/presences')}
        />
        <StatCard
          label="En congé"
          value={formatNumber(onLeave)}
          icon={Plane}
          onClick={() => navigate('/rh/conges')}
        />
        {access.viewSalary && (
          <StatCard
            label="Contrats à échéance (30 j)"
            value={formatNumber(contractsEnding.data ?? 0)}
            icon={CalendarClock}
            loading={contractsEnding.isPending}
          />
        )}
      </div>

      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="md:max-w-xs md:flex-1">
          <Input
            icon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, matricule, poste…"
            aria-label="Rechercher un employé"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Select value={dept} onValueChange={setDept}>
            <SelectTrigger className="md:w-56" aria-label="Département">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tous les départements</SelectItem>
              {(lk.departments.data ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="md:w-44" aria-label="Statut">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="presents">En poste</SelectItem>
              <SelectItem value={ALL}>Tous</SelectItem>
              {Object.entries(EMPLOYEE_STATUS_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="md:ml-auto">
          <Segmented
            label="Affichage"
            value={view}
            onChange={setView}
            options={[
              { value: 'cards', label: 'Cartes', icon: <LayoutGrid /> },
              { value: 'list', label: 'Liste', icon: <List /> },
            ]}
          />
        </div>
      </div>

      {view === 'list' ? (
        <DataTable
          data={filtered}
          columns={columns}
          loading={lk.employees.isPending}
          error={lk.employees.error}
          onRetry={() => void lk.employees.refetch()}
          onRowClick={(e) => navigate(`/rh/employes/${e.id}`)}
          searchable={false}
          exportFileName="employes"
          emptyState={empty}
          getRowId={(e) => e.id}
        />
      ) : lk.employees.isPending ? (
        <Card>
          <LoadingState rows={6} />
        </Card>
      ) : lk.employees.isError ? (
        <Card>
          <ErrorState error={lk.employees.error} onRetry={() => void lk.employees.refetch()} />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>{empty}</Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((e) => (
            <li key={e.id}>
              <Card interactive className="flex h-full flex-col gap-3 p-4">
                <button
                  type="button"
                  onClick={() => navigate(`/rh/employes/${e.id}`)}
                  className="flex items-center gap-3 text-left"
                >
                  <Avatar name={fullName(e)} src={e.photo_url} className="h-12 w-12 text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display font-semibold">{fullName(e)}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {lk.positionTitle(e.position_id)}
                    </span>
                  </span>
                  <Badge tone={EMPLOYEE_STATUS_TONE[e.status]}>
                    {EMPLOYEE_STATUS_LABELS[e.status]}
                  </Badge>
                </button>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    {lk.departmentName(e.department_id)} · {e.matricule}
                  </span>
                  <span>{CONTRACT_TYPE_LABELS[e.contract_type]}</span>
                </div>
                <a
                  href={`tel:${e.phone.replace(/\s/g, '')}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control border border-border px-3 text-sm hover:border-primary/50 md:min-h-9"
                >
                  <Phone className="h-4 w-4 text-primary-ink" /> {e.phone}
                </a>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
