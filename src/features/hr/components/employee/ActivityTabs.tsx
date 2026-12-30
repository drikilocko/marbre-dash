import { createColumnHelper } from '@tanstack/react-table';
import { Download, FileText, HardHat, Plane, Plus, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Can } from '@/auth/Can';
import {
  DataTable,
  EmptyState,
  notify,
  QueryState,
  StatCard,
  useConfirm,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCreate, useList, useRemove, useRestore } from '@/data/hooks';
import {
  DOCUMENT_CATEGORIES,
  type Attendance,
  type DocumentFile,
  type Employee,
  type Payslip,
} from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { ExpiryBadge } from '../Bits';
import { EntityFormDialog } from '../EntityFormDialog';
import { LeaveRequestDialog } from '../LeaveRequestDialog';
import { useHrAccess, useHrSettings } from '../../hooks/useHr';
import { addDays, summarizeAttendance } from '../../lib/attendance';
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_TONE,
  INCIDENT_TYPE_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_TONE,
  LEAVE_TYPE_LABELS,
  PAYROLL_STATUS_LABELS,
  PAYROLL_STATUS_TONE,
  PPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_TONE,
  TRAINING_TYPE_LABELS,
  VISIT_RESULT_LABELS,
} from '../../lib/labels';
import { consumesBalance, formatDays, leaveBalance } from '../../lib/leave';
import { formatHours } from '../../lib/payroll';
import { SAFETY_FORMS, type SafetyKind } from '../safetyForms';

const DOC_LABELS: Record<DocumentFile['category'], string> = {
  plan: 'Plan',
  photo: 'Photo',
  contrat: 'Contrat signé',
  piece_identite: "Pièce d'identité",
  facture: 'Facture',
  pv_reception: 'PV',
  autre: 'Autre',
};
const MAX_BYTES = 2 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    r.readAsDataURL(file);
  });
}

export function DocumentsTab({ employee }: { employee: Employee }) {
  const docs = useList('documents', {
    where: { entity: 'employees', entity_id: employee.id },
    orderBy: { field: 'created_at', direction: 'desc' },
  });
  const create = useCreate('documents');
  const remove = useRemove('documents');
  const restore = useRestore('documents');
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<DocumentFile['category']>('piece_identite');

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) return notify.error(new Error('Fichier trop lourd (2 Mo maximum).'));
    try {
      const storage_path = await readAsDataUrl(file);
      await create.mutateAsync({
        entity: 'employees',
        entity_id: employee.id,
        name: file.name,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        storage_path,
        category,
      });
      notify.success('Document ajouté', file.name);
    } catch (e) {
      notify.error(e);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const del = async (d: DocumentFile) => {
    if (
      !(await confirm({
        title: `Supprimer « ${d.name} » ?`,
        destructive: true,
        confirmLabel: 'Supprimer',
      }))
    )
      return;
    try {
      await remove.mutateAsync(d.id);
      notify.undoable('Document supprimé', () => void restore.mutateAsync(d.id));
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <Card>
      <CardHeader className="gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <CardTitle>Documents scannés</CardTitle>
          <CardDescription>
            Pièce d’identité, contrat signé, diplômes… (photo du téléphone acceptée, 2 Mo max.)
          </CardDescription>
        </div>
        <Can I="documents.create">
          <div className="flex gap-2">
            <Select
              value={category}
              onValueChange={(v) => setCategory(v as DocumentFile['category'])}
            >
              <SelectTrigger className="w-44" aria-label="Catégorie">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {DOC_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
            <Button
              variant="outline"
              onClick={() => fileRef.current?.click()}
              loading={create.isPending}
            >
              <Upload /> Ajouter
            </Button>
          </div>
        </Can>
      </CardHeader>
      <CardContent>
        <QueryState
          query={docs}
          empty={
            <EmptyState
              icon={FileText}
              title="Aucun document"
              description="Scannez ou photographiez la pièce d’identité et le contrat signé."
            />
          }
        >
          {(rows) => (
            <ul className="divide-y divide-border/60">
              {rows.map((d) => (
                <li key={d.id} className="flex min-h-14 items-center gap-3 py-2">
                  <FileText className="h-5 w-5 shrink-0 text-primary-ink" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {DOC_LABELS[d.category]} · {formatDate(d.created_at)} ·{' '}
                      {formatNumber(d.size_bytes / 1024)} Ko
                    </p>
                  </div>
                  {d.storage_path.startsWith('data:') && (
                    <Button variant="ghost" size="icon-sm" asChild aria-label="Télécharger">
                      <a href={d.storage_path} download={d.name}>
                        <Download />
                      </a>
                    </Button>
                  )}
                  <Can I="documents.delete">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Supprimer"
                      onClick={() => void del(d)}
                    >
                      <Trash2 />
                    </Button>
                  </Can>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}

const attCol = createColumnHelper<Attendance>();

export function AttendanceTab({ employee }: { employee: Employee }) {
  const from = addDays(todayIso(), -30);
  const q = useList('attendances', {
    where: { employee_id: employee.id },
    ranges: [{ field: 'work_date', gte: from }],
    orderBy: { field: 'work_date', direction: 'desc' },
  });
  const s = useMemo(
    () => summarizeAttendance(q.data ?? []).get(employee.id),
    [q.data, employee.id],
  );
  const columns = useMemo(
    () => [
      attCol.accessor('work_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue(), 'medium'),
        meta: { mobile: 'primary' },
      }),
      attCol.accessor((a) => `${a.check_in ?? '—'} → ${a.check_out ?? '—'}`, {
        id: 'hours',
        header: 'Entrée → sortie',
        meta: { mobile: 'secondary' },
      }),
      attCol.accessor('late_minutes', {
        header: 'Retard',
        cell: (c) => (c.getValue() ? `${c.getValue()} min` : '—'),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      attCol.accessor('overtime_minutes', {
        header: 'Heures sup',
        cell: (c) => (c.getValue() ? `${formatHours(c.getValue() / 60)} h` : '—'),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      attCol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={ATTENDANCE_TONE[c.getValue()]}>{ATTENDANCE_LABELS[c.getValue()]}</Badge>
        ),
        meta: { mobile: 'trailing', exportValue: (a) => ATTENDANCE_LABELS[a.status] },
      }),
    ],
    [],
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Jours présents (30 j)"
          value={formatNumber(s?.present ?? 0)}
          loading={q.isPending}
        />
        <StatCard
          label="Retards"
          value={formatNumber(s?.late ?? 0)}
          hint={s?.late_minutes ? `${s.late_minutes} min` : undefined}
          loading={q.isPending}
        />
        <StatCard label="Absences" value={formatNumber(s?.absent ?? 0)} loading={q.isPending} />
        <StatCard
          label="Heures sup"
          value={`${formatHours((s?.overtime_minutes ?? 0) / 60)} h`}
          loading={q.isPending}
        />
      </div>
      <DataTable
        data={q.data}
        columns={columns}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        searchable={false}
        exportFileName={`presences_${employee.matricule}`}
      />
    </div>
  );
}

export function LeavesTab({ employee }: { employee: Employee }) {
  const access = useHrAccess();
  const { leaves: settings } = useHrSettings();
  const [open, setOpen] = useState(false);
  const year = Number(todayIso().slice(0, 4));
  const balances = useList('leave_balances', { where: { employee_id: employee.id, year } });
  const leaves = useList('leaves', {
    where: { employee_id: employee.id },
    orderBy: { field: 'start_date', direction: 'desc' },
  });
  const pending = (leaves.data ?? [])
    .filter((l) => l.status === 'en_attente' && consumesBalance(l.type))
    .reduce((s, l) => s + l.days, 0);
  const b = leaveBalance(balances.data?.[0], pending, settings.annual_days);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`Acquis ${year}`}
          value={formatDays(b.acquired)}
          loading={balances.isPending}
        />
        <StatCard label="Report" value={formatDays(b.carried_over)} loading={balances.isPending} />
        <StatCard label="Pris" value={formatDays(b.taken)} loading={balances.isPending} />
        <StatCard
          label="Disponible"
          value={formatDays(b.available)}
          hint={b.pending ? `${formatDays(b.pending)} en attente` : undefined}
          loading={balances.isPending}
        />
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Demandes</CardTitle>
          {access.requestLeave && (
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <Plus /> Demander un congé
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <QueryState
            query={leaves}
            empty={<EmptyState icon={Plane} title="Aucune demande de congé" />}
          >
            {(rows) => (
              <ul className="divide-y divide-border/60">
                {rows.map((l) => (
                  <li key={l.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                    <div>
                      <p className="text-sm font-medium">
                        {LEAVE_TYPE_LABELS[l.type]} · {formatDays(l.days)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(l.start_date)} → {formatDate(l.end_date)}
                        {l.reason ? ` · ${l.reason}` : ''}
                      </p>
                    </div>
                    <Badge tone={LEAVE_STATUS_TONE[l.status]}>
                      {LEAVE_STATUS_LABELS[l.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </CardContent>
      </Card>
      <LeaveRequestDialog open={open} onOpenChange={setOpen} employeeId={employee.id} />
    </div>
  );
}

const slipCol = createColumnHelper<Payslip & { period: string }>();

/** Onglet Paie : rendu seulement si `hr.payroll.view` (jamais pour la Secrétaire). */
export function PayrollTab({ employee }: { employee: Employee }) {
  const navigate = useNavigate();
  const slips = useList('payslips', { where: { employee_id: employee.id } });
  const runs = useList('payroll_runs');
  const advances = useList('advances_loans', {
    where: { employee_id: employee.id },
    orderBy: { field: 'granted_at', direction: 'desc' },
  });
  const [advOpen, setAdvOpen] = useState(false);
  const rows = useMemo(() => {
    const period = new Map((runs.data ?? []).map((r) => [r.id, r.period]));
    return (slips.data ?? [])
      .map((s) => ({ ...s, period: period.get(s.payroll_run_id) ?? '' }))
      .sort((a, b) => b.period.localeCompare(a.period));
  }, [slips.data, runs.data]);
  const columns = useMemo(
    () => [
      slipCol.accessor('period', {
        header: 'Période',
        cell: (c) => formatDate(`${c.getValue()}-01`, 'month'),
        meta: { mobile: 'primary' },
      }),
      slipCol.accessor('gross', {
        header: 'Brut',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'secondary' },
      }),
      slipCol.accessor('employee_deductions', {
        header: 'Retenues',
        cell: (c) => formatMoney(c.getValue()),
        meta: { align: 'right', mobile: 'hidden' },
      }),
      slipCol.accessor('net', {
        header: 'Net à payer',
        cell: (c) => <span className="font-semibold">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      slipCol.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <Badge tone={PAYROLL_STATUS_TONE[c.getValue()]}>
            {PAYROLL_STATUS_LABELS[c.getValue()]}
          </Badge>
        ),
        meta: { mobile: 'hidden' },
      }),
    ],
    [],
  );
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        data={rows}
        columns={columns}
        loading={slips.isPending || runs.isPending}
        error={slips.error ?? runs.error}
        onRetry={() => void slips.refetch()}
        onRowClick={(s) => navigate(`/rh/paie/bulletins/${s.id}`)}
        searchable={false}
        emptyState={
          <EmptyState
            title="Aucun bulletin"
            description="Les bulletins apparaissent après le lancement d’une paie."
          />
        }
      />
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Avances et prêts</CardTitle>
          <Can I="hr.payroll.create">
            <Button variant="outline" size="sm" onClick={() => setAdvOpen(true)}>
              <Plus /> Accorder
            </Button>
          </Can>
        </CardHeader>
        <CardContent>
          <QueryState query={advances} empty={<EmptyState title="Aucune avance en cours" />}>
            {(list) => (
              <ul className="divide-y divide-border/60">
                {list.map((a) => (
                  <li
                    key={a.id}
                    className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {a.type === 'pret' ? 'Prêt' : 'Avance'} de {formatMoney(a.amount)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(a.granted_at)} · {formatMoney(a.monthly_deduction)} / mois
                        {a.reason ? ` · ${a.reason}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num font-medium">{formatMoney(a.remaining)}</p>
                      <Badge tone={a.status === 'en_cours' ? 'warning' : 'neutral'}>
                        {a.status === 'en_cours'
                          ? 'Restant dû'
                          : a.status === 'solde'
                            ? 'Soldé'
                            : 'Annulé'}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </CardContent>
      </Card>
      <AdvanceDialog open={advOpen} onOpenChange={setAdvOpen} employeeId={employee.id} />
    </div>
  );
}

export function AdvanceDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  employeeId?: string;
}) {
  return (
    <EntityFormDialog
      open={open}
      onOpenChange={onOpenChange}
      entity="advances_loans"
      title="Avance ou prêt"
      description="La mensualité sera retenue automatiquement sur les prochaines paies."
      fields={[
        ...(employeeId
          ? []
          : [{ name: 'employee_id', label: 'Employé', type: 'employee' as const, required: true }]),
        {
          name: 'type',
          label: 'Type',
          type: 'select',
          required: true,
          options: [
            { value: 'avance', label: 'Avance sur salaire' },
            { value: 'pret', label: 'Prêt' },
          ],
        },
        { name: 'amount', label: 'Montant', type: 'money', required: true },
        { name: 'installments', label: 'Nombre de mensualités', type: 'number', required: true },
        {
          name: 'monthly_deduction',
          label: 'Retenue mensuelle',
          type: 'money',
          hint: 'Montant ÷ mensualités si vide',
        },
        { name: 'granted_at', label: 'Date', type: 'date', required: true },
        { name: 'reason', label: 'Motif', type: 'text' },
      ]}
      defaults={{ type: 'avance', installments: 1, granted_at: todayIso() }}
      fixed={{ ...(employeeId ? { employee_id: employeeId } : {}), status: 'en_cours' }}
      transform={(v) => {
        const amt = Number(v.amount ?? 0);
        const n = Math.max(1, Number(v.installments ?? 1));
        return {
          ...v,
          monthly_deduction: v.monthly_deduction ?? Math.ceil(amt / n),
          remaining: amt,
        };
      }}
    />
  );
}

export function SafetyTab({ employee }: { employee: Employee }) {
  const today = todayIso();
  const ppe = useList('ppe_issues', {
    where: { employee_id: employee.id },
    orderBy: { field: 'issued_at', direction: 'desc' },
  });
  const visits = useList('medical_visits', {
    where: { employee_id: employee.id },
    orderBy: { field: 'visit_date', direction: 'desc' },
  });
  const trainings = useList('trainings', {
    where: { employee_id: employee.id },
    orderBy: { field: 'obtained_at', direction: 'desc' },
  });
  const incidents = useList('incidents', {
    where: { employee_id: employee.id },
    orderBy: { field: 'occurred_at', direction: 'desc' },
  });
  const [form, setForm] = useState<SafetyKind | null>(null);
  const section = (title: string, kind: SafetyKind, body: ReactNode) => (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <Can I="hr.safety.create">
          <Button variant="outline" size="sm" onClick={() => setForm(kind)}>
            <Plus /> Ajouter
          </Button>
        </Can>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
  const list = <T,>(
    q: {
      data: T[] | undefined;
      isPending: boolean;
      isError: boolean;
      error: unknown;
      refetch: () => unknown;
    },
    render: (r: T) => ReactNode,
  ) => (
    <QueryState
      query={q}
      empty={<EmptyState icon={HardHat} title="Rien d’enregistré" className="py-6" />}
    >
      {(rows) => <ul className="divide-y divide-border/60">{rows.map(render)}</ul>}
    </QueryState>
  );
  const def = form ? SAFETY_FORMS[form] : null;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {section(
        'EPI remis',
        'ppe',
        list(ppe, (p) => (
          <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
            <span>
              {PPE_LABELS[p.item]} × {p.quantity}{' '}
              <span className="text-xs text-muted-foreground">· {formatDate(p.issued_at)}</span>
            </span>
            <ExpiryBadge date={p.expiry_date} today={today} />
          </li>
        )),
      )}
      {section(
        'Visites médicales',
        'visit',
        list(visits, (v) => (
          <li key={v.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
            <span>
              {formatDate(v.visit_date)} · {VISIT_RESULT_LABELS[v.result]}
            </span>
            <ExpiryBadge date={v.next_visit_date} today={today} />
          </li>
        )),
      )}
      {section(
        'Formations et habilitations',
        'training',
        list(trainings, (t) => (
          <li key={t.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
            <span>
              {t.title}{' '}
              <span className="text-xs text-muted-foreground">
                · {TRAINING_TYPE_LABELS[t.type]}
              </span>
            </span>
            <ExpiryBadge date={t.expires_at} today={today} />
          </li>
        )),
      )}
      {section(
        'Accidents et incidents',
        'incident',
        list(incidents, (i) => (
          <li key={i.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
            <span>
              {formatDate(i.occurred_at)} · {INCIDENT_TYPE_LABELS[i.type]}
              {i.lost_days ? ` · ${i.lost_days} j d’arrêt` : ''}
            </span>
            <Badge tone={SEVERITY_TONE[i.severity]}>{SEVERITY_LABELS[i.severity]}</Badge>
          </li>
        )),
      )}
      {def && (
        <EntityFormDialog
          open
          onOpenChange={(o) => !o && setForm(null)}
          entity={def.entity}
          title={def.title}
          fields={def.fields.filter((f) => f.name !== 'employee_id')}
          defaults={def.defaults()}
          fixed={{ employee_id: employee.id }}
          transform={def.transform}
        />
      )}
    </div>
  );
}
