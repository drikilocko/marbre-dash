import { ArrowLeft, CircleCheck, Factory, Grid3x3, Plus, Timer, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import { EmptyState, ErrorState, LoadingState, notify, PageHeader, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useEntity, useList } from '@/data/hooks';
import { OPERATION_TYPES } from '@/domain';
import { formatDate } from '@/lib/format';
import { workOrderProgress, type OperationType } from '../api/productionLogic';
import { useProductionActions } from '../api/useProductionActions';
import { InfoRow, SelectField } from '../components/fields';
import { NonConformityDialog } from '../components/NonConformityDialog';
import {
  formatMinutes,
  OPERATION_TYPE_LABELS,
  OpStatusBadge,
  PriorityBadge,
  useProductionLookups,
  WoStatusBadge,
} from '../components/ProductionBits';

export default function WorkOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const wo = useEntity('work_orders', id);
  const ops = useList('operations', { where: { work_order_id: id ?? '' }, orderBy: { field: 'sequence' } });
  const ncs = useList('non_conformities', { where: { work_order_id: id ?? '' } });
  const lookups = useProductionLookups();
  const { run } = useProductionActions();
  const confirm = useConfirm();
  const canUpdate = usePermission('production.update');
  const [ncOpen, setNcOpen] = useState(false);
  const [newOp, setNewOp] = useState<OperationType | null>(null);

  const progress = useMemo(() => workOrderProgress(ops.data ?? []), [ops.data]);
  const totals = useMemo(() => {
    const list = ops.data ?? [];
    return {
      planned: list.reduce((a, o) => a + o.planned_minutes, 0),
      actual: list.reduce((a, o) => a + (o.actual_minutes ?? 0), 0),
    };
  }, [ops.data]);

  if (wo.isPending) return <LoadingState rows={6} />;
  if (wo.isError) return <ErrorState error={wo.error} onRetry={() => void wo.refetch()} />;
  const w = wo.data;
  if (!w)
    return (
      <EmptyState
        icon={Factory}
        title="Ordre de fabrication introuvable"
        action={
          <Button variant="outline" asChild>
            <Link to="/atelier">Retour à l'atelier</Link>
          </Button>
        }
      />
    );

  const act = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      notify.success(label);
    } catch (e) {
      notify.error(e);
    }
  };

  const machineOptions = lookups.machines.map((m) => ({ value: m.id, label: m.name }));
  const operatorOptions = lookups.employees.map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name}` }));

  return (
    <div>
      <PageHeader
        title={`OF ${w.number}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {w.project_id ? (
              <Link to={`/projets/${w.project_id}`} className="hover:text-primary-ink">
                {lookups.projectLabel(w.project_id)}
              </Link>
            ) : (
              'Sans projet'
            )}
            <WoStatusBadge status={w.status} /> <PriorityBadge priority={w.priority} />
          </span>
        }
        icon={Factory}
        primaryAction={
          w.status !== 'termine' && w.status !== 'annule'
            ? {
                label: 'Pointer',
                icon: Timer,
                permission: 'production.update',
                onClick: () => navigate(`/atelier/pointage?of=${w.id}`),
              }
            : undefined
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/atelier')}>
              <ArrowLeft /> Atelier
            </Button>
            <Button variant="outline" asChild>
              <Link to={`/atelier/calepinage?of=${w.id}`}>
                <Grid3x3 /> Calepinage
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Gamme d'opérations</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {ops.isPending && <LoadingState rows={4} />}
            {(ops.data ?? []).length === 0 && !ops.isPending && <EmptyState title="Aucune opération" />}
            {(ops.data ?? []).map((o, i) => (
              <div key={o.id} className="grid gap-2 rounded-control border border-border/70 p-3 md:grid-cols-[1fr_180px_180px] md:items-center">
                <div className="flex items-center gap-3">
                  <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-sm">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-medium">{OPERATION_TYPE_LABELS[o.type]}</p>
                    <p className="num text-xs text-muted-foreground">
                      prévu {formatMinutes(o.planned_minutes)} · réel {formatMinutes(o.actual_minutes)}
                    </p>
                    {o.status === 'bloque' && o.notes && <p className="text-xs text-danger">{o.notes}</p>}
                  </div>
                  <span className="ml-auto md:hidden">
                    <OpStatusBadge op={o} />
                  </span>
                </div>
                {canUpdate && o.status !== 'termine' ? (
                  <>
                    <SelectField
                      label={<span className="sr-only">Machine</span>}
                      allowNone
                      noneLabel="Sans machine"
                      value={o.machine_id}
                      onChange={(v) => void act('Machine affectée', () => run((a) => a.updateOperation(o, { machine_id: v })))}
                      options={machineOptions}
                    />
                    <SelectField
                      label={<span className="sr-only">Opérateur</span>}
                      allowNone
                      noneLabel="Opérateur…"
                      value={o.operator_id}
                      onChange={(v) => void act('Opérateur affecté', () => run((a) => a.updateOperation(o, { operator_id: v })))}
                      options={operatorOptions}
                    />
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">{lookups.machineName(o.machine_id)}</p>
                    <p className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                      {lookups.employeeName(o.operator_id)}
                      <span className="hidden md:inline">
                        <OpStatusBadge op={o} />
                      </span>
                    </p>
                  </>
                )}
              </div>
            ))}
            {canUpdate && w.status !== 'termine' && (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                <SelectField
                  label="Ajouter une opération"
                  value={newOp}
                  onChange={(v) => setNewOp(v as OperationType | null)}
                  options={OPERATION_TYPES.map((t) => ({ value: t, label: OPERATION_TYPE_LABELS[t] }))}
                  className="flex-1"
                />
                <Button
                  variant="outline"
                  disabled={!newOp}
                  onClick={() =>
                    newOp && void act('Opération ajoutée', () => run((a) => a.addOperation(w, newOp))).then(() => setNewOp(null))
                  }
                >
                  <Plus /> Ajouter
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="pt-5">
              <div className="mb-3">
                <div className="mb-1 flex justify-between text-sm">
                  <span>Avancement</span>
                  <span className="num">{progress.done} / {progress.total}</span>
                </div>
                <Progress value={progress.percent} />
              </div>
              <InfoRow label="Étape en cours">{progress.current ? OPERATION_TYPE_LABELS[progress.current.type] : '—'}</InfoRow>
              <InfoRow label="Début prévu">{formatDate(w.planned_start)}</InfoRow>
              <InfoRow label="Fin prévue">{formatDate(w.planned_end)}</InfoRow>
              <InfoRow label="Fin réelle">{formatDate(w.actual_end)}</InfoRow>
              <InfoRow label="Temps prévu">{formatMinutes(totals.planned)}</InfoRow>
              <InfoRow label="Temps pointé">{formatMinutes(totals.actual)}</InfoRow>
              {w.notes && <p className="mt-3 text-sm text-muted-foreground">{w.notes}</p>}
            </CardContent>
          </Card>
          {canUpdate && w.status !== 'termine' && w.status !== 'annule' && (
            <Card className="flex flex-col gap-2 p-4">
              <Button
                variant="outline"
                onClick={async () => {
                  if (await confirm({ title: `Terminer ${w.number} ?`, description: 'Les opérations restantes seront terminées.' }))
                    void act('OF terminé', () => run((a) => a.setWorkOrderStatus(w, 'termine')));
                }}
              >
                <CircleCheck /> Terminer l'OF
              </Button>
              <Button variant="outline" onClick={() => setNcOpen(true)}>
                <TriangleAlert /> Déclarer une non-conformité
              </Button>
            </Card>
          )}
          {(ncs.data ?? []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Non-conformités</CardTitle>
              </CardHeader>
              <CardContent>
                {(ncs.data ?? []).map((n) => (
                  <InfoRow key={n.id} label={formatDate(n.detected_at)}>
                    {n.description}
                  </InfoRow>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      <NonConformityDialog open={ncOpen} onOpenChange={setNcOpen} workOrderId={w.id} />
    </div>
  );
}
