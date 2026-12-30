import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Fingerprint, MapPin, Navigation, PenLine, Phone, Play, Smartphone, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, usePermissions } from '@/auth';
import { EmptyState, ErrorState, LoadingState, notify } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import type { Installation, Project } from '@/domain';
import { formatDate, todayIso } from '@/lib/format';
import { addDays, isOnTeam } from '../api/planning';
import { nowTime, quickClock, startInstallation } from '../api/service';
import { NativeSelect } from '../components/NativeSelect';
import { PhotoCaptureButton } from '../components/PhotoGallery';
import { ReceptionDialog } from '../components/ReceptionDialog';
import { InstallationStatusBadge } from '../components/StatusBadges';
import { employeeName, useLookups } from '../hooks/useLookups';

const CLOCK_EMPLOYEE_KEY = 'artech.terrain.employee';

/**
 * Vue « Terrain » pour téléphone : mes chantiers du jour, photo, PV signé, pointage.
 * Gros boutons, une action principale (Pointer), tout en 1 à 2 appuis.
 */
export default function FieldPage() {
  const { session } = useAuth();
  const { can } = usePermissions();
  const ds = useDataSource();
  const qc = useQueryClient();
  const lookups = useLookups();
  const today = todayIso();
  const myEmployeeId = session?.user.employee_id ?? null;
  const installations = useList('installations', {
    ranges: [{ field: 'scheduled_date', gte: addDays(today, -1), lte: addDays(today, 7) }],
    orderBy: [{ field: 'scheduled_date' }, { field: 'start_time' }],
  });
  const projects = useList('projects');
  const clients = lookups.clients;
  const [clockEmployee, setClockEmployee] = useState<string>(() => myEmployeeId ?? localStorage.getItem(CLOCK_EMPLOYEE_KEY) ?? '');
  const [clocking, setClocking] = useState(false);
  const [signing, setSigning] = useState<Installation | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  const projectById = useMemo(() => new Map((projects.data ?? []).map((p) => [p.id, p])), [projects.data]);
  const mine = useMemo(() => {
    const list = installations.data ?? [];
    return myEmployeeId ? list.filter((i) => isOnTeam(i, myEmployeeId)) : list;
  }, [installations.data, myEmployeeId]);
  const todays = mine.filter((i) => i.scheduled_date === today || (i.status === 'en_cours' && i.scheduled_date < today));
  const upcoming = mine.filter((i) => i.scheduled_date > today && i.status !== 'terminee').slice(0, 5);

  const clock = async () => {
    if (!clockEmployee) {
      notify.info('Choisissez l’employé à pointer');
      return;
    }
    setClocking(true);
    try {
      const res = await quickClock(ds, clockEmployee, today, nowTime());
      await qc.invalidateQueries({ queryKey: ['attendances'] });
      if (!myEmployeeId) localStorage.setItem(CLOCK_EMPLOYEE_KEY, clockEmployee);
      const who = lookups.employeeLabel(clockEmployee);
      if (res.kind === 'arrivee')
        notify.success(`Arrivée pointée à ${res.attendance.check_in}`, res.attendance.status === 'retard' ? `${who} · en retard` : who);
      else if (res.kind === 'depart') notify.success(`Départ pointé à ${res.attendance.check_out}`, who);
      else notify.info('Journée déjà pointée', `${who} : ${res.attendance.check_in} → ${res.attendance.check_out}`);
    } catch (e) {
      notify.error(e, 'Pointage impossible');
    } finally {
      setClocking(false);
    }
  };

  const start = async (i: Installation) => {
    setStarting(i.id);
    try {
      await startInstallation(ds, i.id, today);
      await Promise.all([qc.invalidateQueries({ queryKey: ['installations'] }), qc.invalidateQueries({ queryKey: ['projects'] })]);
      notify.success('Pose démarrée');
    } catch (e) {
      notify.error(e);
    } finally {
      setStarting(null);
    }
  };

  const clientOf = (p?: Project) => clients.find((c) => c.id === p?.client_id);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 pb-6">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-control border border-primary/25 bg-primary/10 text-primary-ink">
          <Smartphone className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold">Terrain</h1>
          <p className="text-sm capitalize text-muted-foreground">{formatDate(today, 'long')}</p>
        </div>
      </header>

      {can('hr.attendance.create') && (
        <Card className="flex flex-col gap-3 p-4">
          {!myEmployeeId && (
            <FormField label="Employé à pointer">
              <NativeSelect
                value={clockEmployee}
                onChange={(e) => setClockEmployee(e.target.value)}
                placeholder="Choisir…"
                options={lookups.employees.map((e) => ({ value: e.id, label: employeeName(e) }))}
              />
            </FormField>
          )}
          <Button size="xl" className="h-16 w-full text-lg" loading={clocking} onClick={() => void clock()}>
            <Fingerprint className="!size-6" /> Pointer
          </Button>
          <p className="text-center text-xs text-muted-foreground">1er appui : arrivée · 2e appui : départ</p>
        </Card>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">
          {myEmployeeId ? 'Mes chantiers du jour' : 'Chantiers du jour'}
        </h2>
        {installations.isPending ? (
          <LoadingState rows={3} />
        ) : installations.isError ? (
          <ErrorState error={installations.error} onRetry={() => void installations.refetch()} />
        ) : todays.length === 0 ? (
          <Card>
            <EmptyState
              icon={CalendarClock}
              title="Aucune pose aujourd’hui"
              description={upcoming.length ? 'Vos prochaines poses sont listées ci-dessous.' : 'Rien de planifié cette semaine.'}
              action={<Button variant="outline" asChild><Link to="/planning">Voir le planning</Link></Button>}
            />
          </Card>
        ) : (
          todays.map((i) => {
            const p = projectById.get(i.project_id);
            const c = clientOf(p);
            const signed = !!i.reception_signed_at;
            return (
              <Card key={i.id} className="flex flex-col gap-4 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="num text-sm text-muted-foreground">
                      {i.start_time ?? '—'} · {p?.code}
                    </p>
                    <p className="truncate text-lg font-semibold">{p?.name ?? 'Projet'}</p>
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4 shrink-0" />
                      <span className="truncate">{p ? `${p.site_address}, ${p.city}` : '—'}</span>
                    </p>
                  </div>
                  <InstallationStatusBadge status={i.status} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {c && (
                    <Button variant="outline" size="lg" asChild>
                      <a href={`tel:${c.phone}`}>
                        <Phone /> Appeler
                      </a>
                    </Button>
                  )}
                  {p && (
                    <Button variant="outline" size="lg" asChild>
                      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.site_address}, ${p.city}, Togo`)}`} target="_blank" rel="noreferrer">
                        <Navigation /> Itinéraire
                      </a>
                    </Button>
                  )}
                  {i.status === 'planifiee' && can('projects.update') && (
                    <Button variant="secondary" size="lg" loading={starting === i.id} onClick={() => void start(i)} className="col-span-2">
                      <Play /> Démarrer la pose
                    </Button>
                  )}
                  {p && <PhotoCaptureButton projectId={p.id} phase={signed ? 'apres' : i.status === 'planifiee' ? 'avant' : 'pendant'} size="lg" label="Photo" className="w-full" />}
                  {signed ? (
                    <Badge tone="success" className="flex h-12 justify-center text-sm">PV signé</Badge>
                  ) : (
                    can('projects.update') && (
                      <Button variant="outline" size="lg" onClick={() => setSigning(i)} className="border-primary/50">
                        <PenLine /> Signer le PV
                      </Button>
                    )
                  )}
                  <Button variant="ghost" size="lg" asChild className="col-span-2">
                    <Link to={`/planning/poses/${i.id}`}>
                      <FileText /> Fiche de pose
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-base font-semibold">Prochaines poses</h2>
          <Card>
            <ul className="divide-y divide-border/60">
              {upcoming.map((i) => {
                const p = projectById.get(i.project_id);
                return (
                  <li key={i.id}>
                    <Link to={`/planning/poses/${i.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium capitalize">{formatDate(i.scheduled_date, 'long')}</p>
                        <p className="truncate text-sm text-muted-foreground">{p?.name ?? 'Projet'} · {i.start_time}</p>
                      </div>
                      <InstallationStatusBadge status={i.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      {signing && (
        <ReceptionDialog
          installation={signing}
          clientName={clientOf(projectById.get(signing.project_id))?.name ?? ''}
          open={!!signing}
          onOpenChange={(o) => !o && setSigning(null)}
        />
      )}
    </div>
  );
}
