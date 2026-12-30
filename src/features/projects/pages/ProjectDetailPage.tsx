import {
  ArrowLeft,
  CalendarPlus,
  CircleCheck,
  Circle,
  FolderKanban,
  LifeBuoy,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Truck,
  UserRound,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermissions } from '@/auth';
import { EmptyState, ErrorState, LoadingState, notify, PageHeader, useConfirm } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCreate, useEntity, useList, useRemove, useRestore, useUpdate } from '@/data/hooks';
import { PROJECT_TYPE_LABELS, type ProjectTask } from '@/domain';
import { formatDate, formatMoney, formatPercent, todayIso } from '@/lib/format';
import { isProjectLate } from '../api/planning';
import { InstallationFormSheet } from '../components/InstallationFormSheet';
import { PhotoGallery } from '../components/PhotoGallery';
import { ProfitabilityPanel } from '../components/ProfitabilityPanel';
import { ProjectFormSheet } from '../components/ProjectFormSheet';
import {
  InstallationStatusBadge,
  ProjectStatusBadge,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_TONES,
} from '../components/StatusBadges';
import { useLookups } from '../hooks/useLookups';

export default function ProjectDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const confirm = useConfirm();
  const project = useEntity('projects', id);
  const lookups = useLookups();
  const installations = useList('installations', {
    where: { project_id: id },
    orderBy: { field: 'scheduled_date', direction: 'desc' },
  });
  const tickets = useList('after_sales_tickets', { where: { project_id: id } }, { enabled: can('sav.view') });
  const remove = useRemove('projects');
  const restore = useRestore('projects');
  const [editOpen, setEditOpen] = useState(false);
  const [poseOpen, setPoseOpen] = useState(false);

  if (project.isPending) return <LoadingState rows={8} />;
  if (project.isError) return <ErrorState error={project.error} onRetry={() => void project.refetch()} />;
  const p = project.data;
  if (!p)
    return (
      <EmptyState
        icon={FolderKanban}
        title="Projet introuvable"
        description="Il a peut-être été supprimé."
        action={<Button onClick={() => navigate('/projets')}>Retour aux projets</Button>}
      />
    );

  const late = isProjectLate(p, todayIso());
  const del = async () => {
    if (!(await confirm({ title: `Supprimer le projet ${p.code} ?`, description: 'Vous pourrez l’annuler juste après.', destructive: true, confirmLabel: 'Supprimer' })))
      return;
    try {
      await remove.mutateAsync(p.id);
      navigate('/projets');
      notify.undoable(`Projet ${p.code} supprimé`, () => void restore.mutateAsync(p.id));
    } catch (e) {
      notify.error(e);
    }
  };

  const nextPose = (installations.data ?? []).find((i) => i.status === 'planifiee' || i.status === 'en_cours');

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" size="sm" asChild className="self-start">
        <Link to="/projets">
          <ArrowLeft /> Projets
        </Link>
      </Button>
      <PageHeader
        title={p.name}
        icon={FolderKanban}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="num">{p.code}</span> · {lookups.clientName(p.client_id)} · {PROJECT_TYPE_LABELS[p.type]}
            <ProjectStatusBadge status={p.status} late={late} />
          </span>
        }
        primaryAction={
          nextPose
            ? { label: 'Fiche de pose', icon: Printer, onClick: () => navigate(`/planning/poses/${nextPose.id}`) }
            : { label: 'Planifier la pose', icon: CalendarPlus, onClick: () => setPoseOpen(true), permission: 'projects.create' }
        }
        actions={
          <>
            <Can I="projects.update">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil /> Modifier
              </Button>
            </Can>
            <Can I="projects.delete">
              <Button variant="ghost" size="icon" aria-label="Supprimer le projet" onClick={() => void del()}>
                <Trash2 />
              </Button>
            </Can>
          </>
        }
      />

      <Tabs defaultValue="apercu" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="apercu">Aperçu</TabsTrigger>
          <TabsTrigger value="photos">Photos & plans</TabsTrigger>
          <TabsTrigger value="poses">Poses</TabsTrigger>
          {can('sav.view') && <TabsTrigger value="sav">SAV</TabsTrigger>}
          {can('costs.view') && <TabsTrigger value="rentabilite">Rentabilité</TabsTrigger>}
        </TabsList>

        <TabsContent value="apercu" className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Informations</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <Info icon={MapPin} label="Chantier" value={`${p.site_address}, ${p.city}`} />
              <Info icon={UserRound} label="Responsable" value={lookups.employeeLabel(p.manager_id)} />
              <Info icon={CalendarPlus} label="Prévu" value={`${formatDate(p.planned_start)} → ${formatDate(p.planned_end)}`} />
              <Info icon={CircleCheck} label="Réel" value={`${formatDate(p.actual_start)} → ${formatDate(p.actual_end)}`} />
              <div>
                <p className="mb-1 flex justify-between text-xs text-muted-foreground">
                  Avancement <span className="num">{formatPercent(p.progress, 0)}</span>
                </p>
                <Progress value={p.progress} tone={p.progress === 100 ? 'success' : late ? 'danger' : 'gold'} />
              </div>
              <p className="flex justify-between border-t border-border pt-3">
                <span className="text-muted-foreground">Montant HT</span>
                <span className="num font-semibold">{formatMoney(p.sale_amount)}</span>
              </p>
              {p.notes && <p className="whitespace-pre-line text-muted-foreground">{p.notes}</p>}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Étapes du projet</CardTitle>
            </CardHeader>
            <CardContent>
              <TaskList projectId={p.id} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="photos">
          <Card>
            <CardContent className="pt-5">
              <PhotoGallery projectId={p.id} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="poses">
          <Card>
            {(installations.data ?? []).length === 0 ? (
              <EmptyState
                icon={Truck}
                title="Aucune pose planifiée"
                action={
                  <Can I="projects.create">
                    <Button variant="outline" onClick={() => setPoseOpen(true)}>
                      <CalendarPlus /> Planifier la pose
                    </Button>
                  </Can>
                }
              />
            ) : (
              <ul className="divide-y divide-border/60">
                {(installations.data ?? []).map((i) => (
                  <li key={i.id}>
                    <Link to={`/planning/poses/${i.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent/40">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {formatDate(i.scheduled_date, 'long')} <span className="num text-muted-foreground">{i.start_time}</span>
                        </p>
                        <p className="truncate text-sm text-muted-foreground">
                          {lookups.employeeLabel(i.team_lead_id)} +{i.team_member_ids.length} · {i.vehicle ?? 'sans véhicule'}
                        </p>
                      </div>
                      {i.reception_signed_at && <Badge tone="success">PV signé</Badge>}
                      <InstallationStatusBadge status={i.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="sav">
          <Card>
            {(tickets.data ?? []).length === 0 ? (
              <EmptyState icon={LifeBuoy} title="Aucun ticket SAV" action={<Button variant="outline" onClick={() => navigate('/sav?nouveau=1')}>Ouvrir un ticket</Button>} />
            ) : (
              <ul className="divide-y divide-border/60">
                {(tickets.data ?? []).map((t) => (
                  <li key={t.id} className="flex min-h-14 items-center gap-3 px-4">
                    <span className="num text-xs text-muted-foreground">{t.number}</span>
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    <Badge tone={TICKET_STATUS_TONES[t.status]}>{TICKET_STATUS_LABELS[t.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="rentabilite">
          <Can I="costs.view">
            <Card>
              <CardContent className="pt-5">
                <ProfitabilityPanel project={p} />
              </CardContent>
            </Card>
          </Can>
        </TabsContent>
      </Tabs>

      <ProjectFormSheet open={editOpen} onOpenChange={setEditOpen} project={p} />
      <InstallationFormSheet open={poseOpen} onOpenChange={setPoseOpen} projectId={p.id} />
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value: string }) {
  return (
    <p className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" />
      <span>
        <span className="block text-xs text-muted-foreground">{label}</span>
        {value}
      </span>
    </p>
  );
}

function TaskList({ projectId }: { projectId: string }) {
  const tasks = useList('project_tasks', { where: { project_id: projectId }, orderBy: { field: 'position' } });
  const create = useCreate('project_tasks');
  const update = useUpdate('project_tasks');
  const { can } = usePermissions();
  const [title, setTitle] = useState('');
  const list = useMemo(() => tasks.data ?? [], [tasks.data]);

  const toggle = async (t: ProjectTask) => {
    try {
      await update.mutateAsync({ id: t.id, patch: { status: t.status === 'fait' ? 'a_faire' : 'fait' } });
    } catch (e) {
      notify.error(e);
    }
  };
  const add = async () => {
    if (title.trim().length < 2) return;
    try {
      await create.mutateAsync({ project_id: projectId, title: title.trim(), position: list.length });
      setTitle('');
    } catch (e) {
      notify.error(e);
    }
  };

  if (tasks.isPending) return <LoadingState rows={3} />;
  if (tasks.isError) return <ErrorState error={tasks.error} onRetry={() => void tasks.refetch()} />;
  const done = list.filter((t) => t.status === 'fait').length;
  return (
    <div className="flex flex-col gap-3">
      {list.length > 0 && (
        <p className="text-xs text-muted-foreground">
          <span className="num">{done}</span> / <span className="num">{list.length}</span> étapes terminées
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {list.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              disabled={!can('projects.update')}
              onClick={() => void toggle(t)}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-accent/40 disabled:cursor-default"
            >
              {t.status === 'fait' ? <CircleCheck className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5 text-muted-foreground" />}
              <span className={t.status === 'fait' ? 'text-muted-foreground line-through' : ''}>{t.title}</span>
              {t.due_date && <span className="num ml-auto text-xs text-muted-foreground">{formatDate(t.due_date)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Aucune étape. Ajoutez la première ci-dessous.</p>}
      <Can I="projects.create">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nouvelle étape (ex. Métré sur site)" aria-label="Nouvelle étape" />
          <Button type="submit" variant="outline" loading={create.isPending} aria-label="Ajouter l’étape">
            <Plus />
          </Button>
        </form>
      </Can>
    </div>
  );
}
