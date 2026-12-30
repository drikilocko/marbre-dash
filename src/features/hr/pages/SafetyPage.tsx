import { createColumnHelper, type ColumnDef } from '@tanstack/react-table';
import { BellRing, HardHat, Plus, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DataTable, EmptyState, notify, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useList, useUpdate } from '@/data/hooks';
import {
  MACHINE_TYPE_LABELS,
  type Employee,
  type Incident,
  type MedicalVisit,
  type PpeIssue,
  type Training,
} from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatNumber, todayIso } from '@/lib/format';
import { ExpiryBadge } from '../components/Bits';
import { SKILL_KEYS } from '../components/employee/SkillsTab';
import { EntityFormDialog } from '../components/EntityFormDialog';
import { SAFETY_FORMS, type SafetyKind } from '../components/safetyForms';
import { useHrAccess, useHrLookups } from '../hooks/useHr';
import {
  INCIDENT_TYPE_LABELS,
  PPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_TONE,
  SKILL_LEVELS,
  TRAINING_TYPE_LABELS,
  VISIT_RESULT_LABELS,
  VISIT_TYPE_LABELS,
} from '../lib/labels';
import { expiryStatus } from '../lib/safety';

interface Alert {
  id: string;
  employee_id: string | null;
  kind: string;
  label: string;
  date: string | null;
}
const alertCol = createColumnHelper<Alert>();

const TAB_ACTION: Record<string, { kind: SafetyKind; label: string }> = {
  alertes: { kind: 'ppe', label: 'Remettre un EPI' },
  epi: { kind: 'ppe', label: 'Remettre un EPI' },
  visites: { kind: 'visit', label: 'Nouvelle visite' },
  formations: { kind: 'training', label: 'Nouvelle formation' },
  accidents: { kind: 'incident', label: 'Déclarer un accident' },
  competences: { kind: 'training', label: 'Nouvelle formation' },
};

export default function SafetyPage() {
  const navigate = useNavigate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const [params, setParams] = useSearchParams();
  const tab = TAB_ACTION[params.get('onglet') ?? ''] ? params.get('onglet')! : 'alertes';
  const [form, setForm] = useState<SafetyKind | null>(null);
  const today = todayIso();

  // Raccourci Ctrl+K : /rh/securite?onglet=accidents&nouveau=1
  useEffect(() => {
    if (params.get('nouveau') !== '1') return;
    if (access.editSafety) setForm(TAB_ACTION[tab]!.kind);
    const next = new URLSearchParams(params);
    next.delete('nouveau');
    setParams(next, { replace: true });
  }, [params, setParams, access.editSafety, tab]);

  const ppe = useList('ppe_issues', { orderBy: { field: 'issued_at', direction: 'desc' } });
  const visits = useList('medical_visits', { orderBy: { field: 'visit_date', direction: 'desc' } });
  const trainings = useList('trainings', { orderBy: { field: 'obtained_at', direction: 'desc' } });
  const incidents = useList('incidents', { orderBy: { field: 'occurred_at', direction: 'desc' } });
  const update = useUpdate('employees');

  // Une alerte par équipement / visite / habilitation : seule la remise la plus récente compte.
  const alerts = useMemo<Alert[]>(() => {
    const latest = <T,>(rows: T[], key: (r: T) => string, date: (r: T) => string) => {
      const m = new Map<string, T>();
      for (const r of rows) {
        const k = key(r);
        const cur = m.get(k);
        if (!cur || date(r) > date(cur)) m.set(k, r);
      }
      return [...m.values()];
    };
    const out: Alert[] = [
      ...latest(
        ppe.data ?? [],
        (p) => `${p.employee_id}|${p.item}`,
        (p) => p.issued_at,
      ).map((p: PpeIssue) => ({
        id: p.id,
        employee_id: p.employee_id,
        kind: 'EPI',
        label: PPE_LABELS[p.item],
        date: p.expiry_date,
      })),
      ...latest(
        visits.data ?? [],
        (v) => v.employee_id,
        (v) => v.visit_date,
      ).map((v: MedicalVisit) => ({
        id: v.id,
        employee_id: v.employee_id,
        kind: 'Visite médicale',
        label: VISIT_TYPE_LABELS[v.type],
        date: v.next_visit_date,
      })),
      ...latest(
        trainings.data ?? [],
        (t) => `${t.employee_id}|${t.title}`,
        (t) => t.obtained_at,
      ).map((t: Training) => ({
        id: t.id,
        employee_id: t.employee_id,
        kind: TRAINING_TYPE_LABELS[t.type],
        label: t.title,
        date: t.expires_at,
      })),
    ];
    return out
      .filter((a) => {
        const s = expiryStatus(a.date, today);
        return s === 'expired' || s === 'soon';
      })
      .filter((a) => lk.employeeById.get(a.employee_id ?? '')?.status !== 'sorti')
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  }, [ppe.data, visits.data, trainings.data, today, lk.employeeById]);

  const expired = alerts.filter((a) => expiryStatus(a.date, today) === 'expired').length;
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const accidentsYear = (incidents.data ?? []).filter(
    (i) => i.type === 'accident_travail' && i.occurred_at.slice(0, 10) >= yearStart,
  );
  const lostDays = accidentsYear.reduce((s, i) => s + i.lost_days, 0);

  const nameCol = <T extends { employee_id: string | null }>() =>
    ({
      id: 'employee',
      header: 'Employé',
      accessorFn: (r: T) => lk.name(r.employee_id),
      meta: { mobile: 'primary' },
    }) as ColumnDef<T, string>;

  const alertColumns = useMemo(
    () => [
      nameCol<Alert>(),
      alertCol.accessor('kind', { header: 'Type', meta: { mobile: 'hidden' } }),
      alertCol.accessor('label', { header: 'Élément', meta: { mobile: 'secondary' } }),
      alertCol.accessor('date', {
        header: 'Échéance',
        cell: (c) => <ExpiryBadge date={c.getValue()} today={today} />,
        meta: { mobile: 'trailing', exportValue: (a) => a.date ?? '' },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lk, today],
  );

  const ppeColumns = useMemo<ColumnDef<PpeIssue, unknown>[]>(
    () => [
      nameCol<PpeIssue>() as ColumnDef<PpeIssue, unknown>,
      {
        id: 'item',
        header: 'Équipement',
        accessorFn: (p) => PPE_LABELS[p.item],
        meta: { mobile: 'secondary' },
      },
      {
        id: 'quantity',
        header: 'Qté',
        accessorKey: 'quantity',
        meta: { align: 'right', mobile: 'hidden' },
      },
      {
        id: 'issued_at',
        header: 'Remis le',
        accessorKey: 'issued_at',
        cell: (c) => formatDate(c.getValue() as string),
        meta: { mobile: 'hidden' },
      },
      {
        id: 'expiry',
        header: 'Renouvellement',
        accessorKey: 'expiry_date',
        cell: (c) => <ExpiryBadge date={c.getValue() as string | null} today={today} />,
        meta: { mobile: 'trailing' },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lk, today],
  );
  const visitColumns = useMemo<ColumnDef<MedicalVisit, unknown>[]>(
    () => [
      nameCol<MedicalVisit>() as ColumnDef<MedicalVisit, unknown>,
      {
        id: 'type',
        header: 'Type',
        accessorFn: (v) => VISIT_TYPE_LABELS[v.type],
        meta: { mobile: 'hidden' },
      },
      {
        id: 'visit_date',
        header: 'Date',
        accessorKey: 'visit_date',
        cell: (c) => formatDate(c.getValue() as string),
        meta: { mobile: 'secondary' },
      },
      {
        id: 'result',
        header: 'Résultat',
        accessorFn: (v) => VISIT_RESULT_LABELS[v.result],
        cell: (c) => (
          <Badge
            tone={
              c.row.original.result === 'apte'
                ? 'success'
                : c.row.original.result === 'inapte'
                  ? 'danger'
                  : 'warning'
            }
          >
            {c.getValue() as string}
          </Badge>
        ),
        meta: { mobile: 'hidden' },
      },
      {
        id: 'next',
        header: 'Prochaine visite',
        accessorKey: 'next_visit_date',
        cell: (c) => <ExpiryBadge date={c.getValue() as string | null} today={today} />,
        meta: { mobile: 'trailing' },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lk, today],
  );
  const trainingColumns = useMemo<ColumnDef<Training, unknown>[]>(
    () => [
      nameCol<Training>() as ColumnDef<Training, unknown>,
      { id: 'title', header: 'Intitulé', accessorKey: 'title', meta: { mobile: 'secondary' } },
      {
        id: 'type',
        header: 'Type',
        accessorFn: (t) => TRAINING_TYPE_LABELS[t.type],
        meta: { mobile: 'hidden' },
      },
      {
        id: 'provider',
        header: 'Organisme',
        accessorFn: (t) => t.provider ?? '—',
        meta: { mobile: 'hidden' },
      },
      {
        id: 'obtained',
        header: 'Obtenue le',
        accessorKey: 'obtained_at',
        cell: (c) => formatDate(c.getValue() as string),
        meta: { mobile: 'hidden' },
      },
      {
        id: 'expires',
        header: 'Validité',
        accessorKey: 'expires_at',
        cell: (c) => <ExpiryBadge date={c.getValue() as string | null} today={today} />,
        meta: { mobile: 'trailing' },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lk, today],
  );
  const incidentColumns = useMemo<ColumnDef<Incident, unknown>[]>(
    () => [
      {
        id: 'occurred',
        header: 'Date',
        accessorKey: 'occurred_at',
        cell: (c) => formatDateTime(c.getValue() as string),
        meta: { mobile: 'primary' },
      },
      {
        id: 'type',
        header: 'Type',
        accessorFn: (i) => INCIDENT_TYPE_LABELS[i.type],
        meta: { mobile: 'secondary' },
      },
      {
        id: 'employee',
        header: 'Employé',
        accessorFn: (i) => lk.name(i.employee_id),
        meta: { mobile: 'hidden' },
      },
      {
        id: 'location',
        header: 'Lieu',
        accessorFn: (i) => i.location ?? '—',
        meta: { mobile: 'hidden' },
      },
      {
        id: 'lost',
        header: 'Jours d’arrêt',
        accessorKey: 'lost_days',
        meta: { align: 'right', mobile: 'hidden' },
      },
      {
        id: 'severity',
        header: 'Gravité',
        accessorKey: 'severity',
        cell: (c) => (
          <Badge tone={SEVERITY_TONE[c.row.original.severity]}>
            {SEVERITY_LABELS[c.row.original.severity]}
          </Badge>
        ),
        meta: { mobile: 'trailing', exportValue: (i) => SEVERITY_LABELS[i.severity] },
      },
    ],
    [lk],
  );

  // Matrice de compétences : personnel de production (ou ayant au moins une compétence).
  const matrixPeople = lk.active.filter((e) => {
    const cat = lk.positionById.get(e.position_id)?.category;
    return cat === 'production' || Object.values(e.skills).some((v) => v > 0);
  });
  const cycle = async (e: Employee, key: string) => {
    if (!access.updateEmployee) return;
    const next = ((e.skills[key] ?? 0) + 1) % 5;
    try {
      await update.mutateAsync({ id: e.id, patch: { skills: { ...e.skills, [key]: next } } });
    } catch (err) {
      notify.error(err);
    }
  };

  const action = TAB_ACTION[tab]!;
  const def = form ? SAFETY_FORMS[form] : null;
  const openEmployee = (row: { employee_id: string | null }) =>
    row.employee_id && navigate(`/rh/employes/${row.employee_id}?onglet=securite`);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sécurité au travail"
        description="EPI, visites médicales, accidents, habilitations et compétences."
        icon={HardHat}
        primaryAction={{
          label: action.label,
          icon: Plus,
          onClick: () => setForm(action.kind),
          permission: 'hr.safety.create',
        }}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Échéances dépassées"
          value={formatNumber(expired)}
          icon={BellRing}
          loading={ppe.isPending}
          onClick={() => setParams({ onglet: 'alertes' }, { replace: true })}
        />
        <StatCard
          label="À renouveler (30 j)"
          value={formatNumber(alerts.length - expired)}
          loading={ppe.isPending}
        />
        <StatCard
          label={`Accidents du travail ${today.slice(0, 4)}`}
          value={formatNumber(accidentsYear.length)}
          hint={lostDays ? `${lostDays} j d’arrêt` : undefined}
          icon={ShieldCheck}
          loading={incidents.isPending}
        />
        <StatCard
          label="Habilitations suivies"
          value={formatNumber(trainings.data?.length ?? 0)}
          loading={trainings.isPending}
        />
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams({ onglet: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="alertes">
            Alertes{' '}
            {alerts.length > 0 && (
              <Badge tone={expired ? 'danger' : 'warning'}>{alerts.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="epi">EPI</TabsTrigger>
          <TabsTrigger value="visites">Visites médicales</TabsTrigger>
          <TabsTrigger value="accidents">Accidents</TabsTrigger>
          <TabsTrigger value="formations">Formations</TabsTrigger>
          <TabsTrigger value="competences">Compétences</TabsTrigger>
        </TabsList>
        <TabsContent value="alertes">
          <DataTable
            data={alerts}
            columns={alertColumns}
            loading={ppe.isPending || visits.isPending || trainings.isPending}
            error={ppe.error ?? visits.error ?? trainings.error}
            onRetry={() => {
              void ppe.refetch();
              void visits.refetch();
              void trainings.refetch();
            }}
            onRowClick={openEmployee}
            exportFileName="alertes_securite"
            emptyState={
              <EmptyState
                icon={ShieldCheck}
                title="Tout est à jour"
                description="Aucun EPI, visite ou habilitation n’expire dans les 30 jours."
              />
            }
          />
        </TabsContent>
        <TabsContent value="epi">
          <DataTable
            data={ppe.data}
            columns={ppeColumns}
            loading={ppe.isPending}
            error={ppe.error}
            onRetry={() => void ppe.refetch()}
            onRowClick={openEmployee}
            exportFileName="epi"
          />
        </TabsContent>
        <TabsContent value="visites">
          <DataTable
            data={visits.data}
            columns={visitColumns}
            loading={visits.isPending}
            error={visits.error}
            onRetry={() => void visits.refetch()}
            onRowClick={openEmployee}
            exportFileName="visites_medicales"
          />
        </TabsContent>
        <TabsContent value="accidents">
          <DataTable
            data={incidents.data}
            columns={incidentColumns}
            loading={incidents.isPending}
            error={incidents.error}
            onRetry={() => void incidents.refetch()}
            onRowClick={openEmployee}
            exportFileName="accidents"
            emptyState={<EmptyState icon={ShieldCheck} title="Aucun accident déclaré" />}
          />
        </TabsContent>
        <TabsContent value="formations">
          <DataTable
            data={trainings.data}
            columns={trainingColumns}
            loading={trainings.isPending}
            error={trainings.error}
            onRetry={() => void trainings.refetch()}
            onRowClick={openEmployee}
            exportFileName="formations"
          />
        </TabsContent>
        <TabsContent value="competences">
          <Card className="flex flex-col gap-3 p-4">
            <p className="text-sm text-muted-foreground">
              Niveaux : {SKILL_LEVELS.map((l, i) => `${i} ${l.toLowerCase()}`).join(' · ')}.{' '}
              {access.updateEmployee && 'Touchez une case pour changer le niveau.'}
            </p>
            {matrixPeople.length === 0 ? (
              <EmptyState title="Aucun opérateur" />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full border-separate border-spacing-1 text-sm">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-10 min-w-44 bg-card text-left text-xs font-medium text-muted-foreground"
                      >
                        Opérateur
                      </th>
                      {SKILL_KEYS.map((k) => (
                        <th
                          key={k}
                          scope="col"
                          className="min-w-20 text-center text-xs font-medium text-muted-foreground"
                        >
                          {MACHINE_TYPE_LABELS[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixPeople.map((e) => (
                      <tr key={e.id}>
                        <th
                          scope="row"
                          className="sticky left-0 z-10 truncate bg-card text-left font-normal"
                        >
                          <button
                            type="button"
                            className="min-h-11 text-left hover:text-primary-ink"
                            onClick={() => navigate(`/rh/employes/${e.id}?onglet=competences`)}
                          >
                            {lk.name(e.id)}
                          </button>
                        </th>
                        {SKILL_KEYS.map((k) => {
                          const v = e.skills[k] ?? 0;
                          return (
                            <td key={k} className="p-0">
                              <button
                                type="button"
                                disabled={!access.updateEmployee || update.isPending}
                                onClick={() => void cycle(e, k)}
                                title={`${MACHINE_TYPE_LABELS[k]} : ${SKILL_LEVELS[v]}`}
                                aria-label={`${lk.name(e.id)}, ${MACHINE_TYPE_LABELS[k]} : niveau ${v}`}
                                className={cn(
                                  'num flex h-11 w-full items-center justify-center rounded-control border text-sm font-semibold disabled:cursor-default',
                                  v === 0 && 'border-border text-muted-foreground',
                                  v === 1 && 'border-warning/40 bg-warning/10 text-warning',
                                  v === 2 && 'border-info/40 bg-info/10 text-info',
                                  v >= 3 && 'border-success/40 bg-success/15 text-success',
                                )}
                              >
                                {v}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr>
                      <th
                        scope="row"
                        className="sticky left-0 bg-card text-left text-xs font-medium text-muted-foreground"
                      >
                        Autonomes (≥ 2)
                      </th>
                      {SKILL_KEYS.map((k) => {
                        const count = matrixPeople.filter((e) => (e.skills[k] ?? 0) >= 2).length;
                        return (
                          <td
                            key={k}
                            className={cn(
                              'num text-center text-sm font-semibold',
                              count < 2 ? 'text-danger' : 'text-foreground',
                            )}
                            title={count < 2 ? 'Polyvalence insuffisante' : undefined}
                          >
                            {count}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
      {def && (
        <EntityFormDialog
          open
          onOpenChange={(o) => !o && setForm(null)}
          entity={def.entity}
          title={def.title}
          fields={def.fields}
          defaults={def.defaults()}
          transform={def.transform}
        />
      )}
    </div>
  );
}
