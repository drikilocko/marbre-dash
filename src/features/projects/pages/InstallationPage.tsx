import { ArrowLeft, Clock, MapPin, PenLine, Pencil, Phone, Play, Printer, Truck, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermissions } from '@/auth';
import { EmptyState, ErrorState, LoadingState, notify, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDataSource } from '@/data';
import { useEntity, useList } from '@/data/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { PROJECT_TYPE_LABELS, type Client, type Installation, type Project } from '@/domain';
import { formatDate, formatDateTime, todayIso } from '@/lib/format';
import { startInstallation } from '../api/service';
import { InstallationFormSheet } from '../components/InstallationFormSheet';
import { PhotoCaptureButton } from '../components/PhotoGallery';
import { PrintArea } from '../components/PrintArea';
import { ReceptionDialog } from '../components/ReceptionDialog';
import { InstallationStatusBadge } from '../components/StatusBadges';
import { useLookups } from '../hooks/useLookups';

/** Fiche de pose (imprimable, lisible sur téléphone) + PV de réception signé. */
export default function InstallationPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const ds = useDataSource();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const inst = useEntity('installations', id);
  const project = useEntity('projects', inst.data?.project_id);
  const client = useEntity('clients', project.data?.client_id);
  const company = useList('settings', { where: { key: 'company' } }, { enabled: can('system.settings.view') });
  const lookups = useLookups();
  const [pvOpen, setPvOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  if (inst.isPending || (inst.data && project.isPending)) return <LoadingState rows={8} />;
  if (inst.isError) return <ErrorState error={inst.error} onRetry={() => void inst.refetch()} />;
  const i = inst.data;
  const p = project.data;
  if (!i || !p)
    return (
      <EmptyState
        title="Pose introuvable"
        action={<Button onClick={() => navigate('/planning')}>Retour au planning</Button>}
      />
    );

  const team = [i.team_lead_id, ...i.team_member_ids].filter((x): x is string => !!x);
  const companyName = (company.data?.[0]?.value as { name?: string } | undefined)?.name ?? 'Artech Marbrerie';
  const signed = !!i.reception_signed_at;

  const start = async () => {
    setStarting(true);
    try {
      await startInstallation(ds, i.id, todayIso());
      await Promise.all([qc.invalidateQueries({ queryKey: ['installations'] }), qc.invalidateQueries({ queryKey: ['projects'] })]);
      notify.success('Pose démarrée');
    } catch (e) {
      notify.error(e);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" size="sm" asChild className="self-start">
        <Link to={`/projets/${p.id}`}>
          <ArrowLeft /> {p.code}
        </Link>
      </Button>
      <PageHeader
        title="Fiche de pose"
        description={
          <span className="flex flex-wrap items-center gap-2">
            {p.name} · {formatDate(i.scheduled_date, 'long')} <InstallationStatusBadge status={i.status} />
          </span>
        }
        primaryAction={
          signed
            ? { label: 'Imprimer', icon: Printer, onClick: () => window.print() }
            : { label: 'Faire signer le PV', icon: PenLine, onClick: () => setPvOpen(true), permission: 'projects.update' }
        }
        actions={
          <>
            {!signed && (
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Imprimer
              </Button>
            )}
            <Can I="projects.update">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil /> Modifier
              </Button>
            </Can>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Chantier</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <Line icon={MapPin} label="Adresse" value={`${p.site_address}, ${p.city}`} />
            <Line icon={Clock} label="Rendez-vous" value={`${formatDate(i.scheduled_date, 'long')} à ${i.start_time ?? '—'}`} />
            <Line icon={Users} label="Équipe" value={team.map((t) => lookups.employeeLabel(t)).join(', ') || '—'} />
            <Line icon={Truck} label="Véhicule" value={i.vehicle ?? '—'} />
            {client.data && (
              <div className="flex items-start gap-2 sm:col-span-2">
                <Phone className="mt-0.5 h-4 w-4 text-primary-ink" />
                <span>
                  <span className="block text-xs text-muted-foreground">Client</span>
                  {client.data.name} ·{' '}
                  <a href={`tel:${client.data.phone}`} className="num text-primary-ink underline-offset-4 hover:underline">
                    {client.data.phone}
                  </a>
                </span>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sur place</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {i.status === 'planifiee' && (
              <Can I="projects.update">
                <Button size="lg" variant="secondary" loading={starting} onClick={() => void start()}>
                  <Play /> Démarrer la pose
                </Button>
              </Can>
            )}
            <PhotoCaptureButton projectId={p.id} phase={signed ? 'apres' : 'pendant'} size="lg" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            PV de réception {signed ? <Badge tone="success">Signé</Badge> : <Badge tone="warning">À signer</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {signed ? (
            <SignedBlock installation={i} />
          ) : (
            <EmptyState
              icon={PenLine}
              title="PV non signé"
              description="À la fin de la pose, faites signer le client au doigt sur le téléphone."
              action={
                <Can I="projects.update">
                  <Button size="lg" variant="outline" onClick={() => setPvOpen(true)}>
                    <PenLine /> Faire signer le PV
                  </Button>
                </Can>
              }
            />
          )}
        </CardContent>
      </Card>

      <PrintArea>
        <PrintSheet installation={i} project={p} client={client.data ?? null} companyName={companyName} team={team.map((t) => lookups.employeeLabel(t))} />
      </PrintArea>

      <ReceptionDialog installation={i} clientName={client.data?.name ?? ''} open={pvOpen} onOpenChange={setPvOpen} />
      <InstallationFormSheet open={editOpen} onOpenChange={setEditOpen} installation={i} />
    </div>
  );
}

function Line({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" />
      <span>
        <span className="block text-xs text-muted-foreground">{label}</span>
        {value}
      </span>
    </div>
  );
}

function SignedBlock({ installation: i }: { installation: Installation }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="text-sm">
        <p>
          Signé par <span className="font-medium">{i.signed_by}</span>
        </p>
        <p className="text-muted-foreground">le {formatDateTime(i.reception_signed_at)}</p>
        <p className="mt-3 font-medium">{i.reserves ? 'Réserves' : 'Réception sans réserve'}</p>
        {i.reserves && <p className="whitespace-pre-line text-warning">{i.reserves}</p>}
      </div>
      {i.signature_path ? (
        <img src={i.signature_path} alt={`Signature de ${i.signed_by ?? 'client'}`} className="h-40 w-full rounded-card border border-border bg-carrare object-contain" />
      ) : (
        <p className="text-sm text-muted-foreground">Signature papier (non numérisée).</p>
      )}
    </div>
  );
}

function PrintSheet({
  installation: i,
  project: p,
  client,
  companyName,
  team,
}: {
  installation: Installation;
  project: Project;
  client: Client | null;
  companyName: string;
  team: string[];
}) {
  const row = 'flex justify-between border-b border-border py-1.5';
  return (
    <div className="mx-auto flex max-w-[180mm] flex-col gap-4">
      <header className="flex items-end justify-between border-b-2 border-primary pb-2">
        <div>
          <p className="font-display text-xl font-semibold">{companyName}</p>
          <p className="text-muted-foreground">Fiche de pose et procès-verbal de réception</p>
        </div>
        <p className="num text-right">
          {p.code}
          <br />
          {formatDate(i.scheduled_date, 'long')}
        </p>
      </header>
      <section>
        <h2 className="mb-1 font-semibold">Chantier</h2>
        <p className={row}><span>Projet</span><span>{p.name} ({PROJECT_TYPE_LABELS[p.type]})</span></p>
        <p className={row}><span>Client</span><span>{client?.name ?? '—'} · {client?.phone ?? ''}</span></p>
        <p className={row}><span>Adresse</span><span>{p.site_address}, {p.city}</span></p>
        <p className={row}><span>Heure</span><span>{i.start_time ?? '—'}</span></p>
        <p className={row}><span>Équipe</span><span>{team.join(', ') || '—'}</span></p>
        <p className={row}><span>Véhicule</span><span>{i.vehicle ?? '—'}</span></p>
      </section>
      <section>
        <h2 className="mb-1 font-semibold">Contrôles à la pose</h2>
        {['Supports et niveaux vérifiés', 'Pièces conformes au plan (cotes, chants, découpes)', 'Joints et silicone réalisés', 'Nettoyage du chantier', 'Explications d’entretien données au client'].map((c) => (
          <p key={c} className="flex items-center gap-2 py-1">
            <span className="inline-block h-3.5 w-3.5 border border-foreground" /> {c}
          </p>
        ))}
      </section>
      <section>
        <h2 className="mb-1 font-semibold">Procès-verbal de réception</h2>
        <p>
          Le client soussigné déclare réceptionner les travaux {i.reserves ? 'avec les réserves suivantes :' : i.reception_signed_at ? 'sans réserve.' : 'avec / sans réserves (rayer la mention inutile) :'}
        </p>
        <p className="min-h-16 whitespace-pre-line border border-border p-2">{i.reserves ?? ''}</p>
        <div className="mt-3 grid grid-cols-2 gap-6">
          <div>
            <p className="font-medium">Pour {companyName}</p>
            <p className="text-muted-foreground">Chef d’équipe : {team[0] ?? '—'}</p>
            <div className="mt-2 h-24 border border-border" />
          </div>
          <div>
            <p className="font-medium">Le client : {i.signed_by ?? client?.name ?? ''}</p>
            <p className="text-muted-foreground">{i.reception_signed_at ? `Signé le ${formatDateTime(i.reception_signed_at)}` : 'Date :'}</p>
            <div className="mt-2 flex h-24 items-center justify-center border border-border">
              {i.signature_path && <img src={i.signature_path} alt="Signature du client" className="max-h-full" />}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
