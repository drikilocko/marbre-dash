import { CalendarPlus, FileText, GripVertical, Phone, Plus, Target, UserPlus } from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '@/auth';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  notify,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useCreate, useList } from '@/data';
import {
  ACQUISITION_SOURCES,
  LEAD_STAGES,
  LEAD_STAGE_LABELS,
  PROJECT_TYPES,
  PROJECT_TYPE_LABELS,
  SOURCE_LABELS,
  type Lead,
  type ProjectType,
} from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import {
  LOST_REASONS,
  STAGE_PROBABILITY,
  groupByStage,
  pipelineValue,
  winRate,
  type LeadStage,
} from '../api/crmLogic';
import { useCrmService } from '../api/crmService';
import { ActivityDialog } from '../components/Activities';
import { NumberInput } from '../components/NumberInput';
import { SelectField } from '../components/SelectField';
import { STAGE_TONES } from '../lib/ui';

export default function LeadsPage() {
  const leads = useList('leads', { orderBy: { field: 'created_at', direction: 'desc' } });
  const service = useCrmService();
  const canMove = usePermission('leads.update');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [losing, setLosing] = useState<Lead | null>(null);
  const [dragOver, setDragOver] = useState<LeadStage | null>(null);

  const groups = useMemo(() => groupByStage(leads.data ?? []), [leads.data]);
  const value = pipelineValue(leads.data ?? []);
  const rate = winRate(leads.data ?? []);
  const opened = (leads.data ?? []).find((l) => l.id === openId) ?? null;

  const move = async (lead: Lead, to: LeadStage) => {
    if (lead.stage === to) return;
    if (to === 'perdu') {
      setLosing(lead);
      return;
    }
    try {
      await service.moveLead(lead, to);
      notify.success(`${lead.name} → ${LEAD_STAGE_LABELS[to]}`);
    } catch (e) {
      notify.error(e);
    }
  };

  const onDrop = (to: LeadStage) => (e: DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const lead = (leads.data ?? []).find((l) => l.id === id);
    if (lead) void move(lead, to);
  };

  return (
    <div>
      <PageHeader
        title="Prospects"
        description="Glissez une carte d'une colonne à l'autre (sur téléphone : « Étape »)."
        icon={Target}
        primaryAction={{
          label: 'Nouveau prospect',
          icon: Plus,
          permission: 'leads.create',
          onClick: () => setCreating(true),
        }}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Pipeline ouvert"
          value={formatMoney(value.gross, { compact: true })}
          loading={leads.isPending}
        />
        <StatCard
          label="Pondéré"
          value={formatMoney(value.weighted, { compact: true })}
          hint="× probabilité"
          loading={leads.isPending}
        />
        <StatCard
          label="Taux de transformation"
          value={formatPercent(rate, 0)}
          loading={leads.isPending}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {leads.isPending ? (
        <LoadingState rows={5} />
      ) : leads.isError ? (
        <ErrorState error={leads.error} onRetry={() => void leads.refetch()} />
      ) : (leads.data ?? []).length === 0 ? (
        <EmptyState
          icon={Target}
          title="Aucun prospect"
          description="Saisissez la première demande : nom, téléphone, type de projet."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus /> Nouveau prospect
            </Button>
          }
        />
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
          {LEAD_STAGES.map((stage) => {
            const items = groups[stage];
            const total = items.reduce((s, l) => s + l.estimated_amount, 0);
            return (
              <section
                key={stage}
                aria-label={LEAD_STAGE_LABELS[stage]}
                onDragOver={(e) => {
                  if (!canMove) return;
                  e.preventDefault();
                  setDragOver(stage);
                }}
                onDragLeave={() => setDragOver((s) => (s === stage ? null : s))}
                onDrop={onDrop(stage)}
                className={cn(
                  'flex w-[82vw] shrink-0 snap-start flex-col gap-2 rounded-card border border-border bg-muted/30 p-3 transition-colors sm:w-72',
                  dragOver === stage && 'border-primary bg-primary/10',
                )}
              >
                <header className="flex items-center justify-between gap-2 px-1">
                  <span className="flex items-center gap-2 font-display font-semibold">
                    <Badge tone={STAGE_TONES[stage]}>{formatNumber(items.length)}</Badge>
                    {LEAD_STAGE_LABELS[stage]}
                  </span>
                  <span className="num text-xs text-muted-foreground">
                    {formatMoney(total, { compact: true })}
                  </span>
                </header>
                <ul className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto">
                  {items.map((l) => (
                    <li key={l.id}>
                      <Card
                        interactive
                        draggable={canMove}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', l.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        className="flex flex-col gap-1 p-3"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenId(l.id)}
                          className="flex min-h-11 items-start gap-2 text-left"
                        >
                          {canMove && (
                            <GripVertical
                              className="mt-0.5 hidden h-4 w-4 shrink-0 text-muted-foreground md:block"
                              aria-hidden
                            />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{l.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {PROJECT_TYPE_LABELS[l.project_type]} · {SOURCE_LABELS[l.source]}
                            </span>
                            {l.stage === 'perdu' && l.lost_reason && (
                              <span className="block truncate text-xs text-danger">
                                {l.lost_reason}
                              </span>
                            )}
                          </span>
                          <span className="num shrink-0 text-sm">
                            {formatMoney(l.estimated_amount, { compact: true })}
                          </span>
                        </button>
                        {canMove && (
                          <div className="md:hidden">
                            <SelectField
                              label={<span className="sr-only">Étape de {l.name}</span>}
                              value={l.stage}
                              onChange={(v) => void move(l, v as LeadStage)}
                              options={LEAD_STAGES.map((s) => ({
                                value: s,
                                label: `Étape : ${LEAD_STAGE_LABELS[s]}`,
                              }))}
                            />
                          </div>
                        )}
                      </Card>
                    </li>
                  ))}
                  {items.length === 0 && (
                    <li className="rounded-control border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                      Déposez une carte ici
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {creating && <NewLeadDialog onClose={() => setCreating(false)} />}
      {opened && <LeadSheet lead={opened} onClose={() => setOpenId(null)} onMove={move} />}
      {losing && (
        <LostDialog
          lead={losing}
          onClose={() => setLosing(null)}
          onConfirm={async (reason) => {
            try {
              await service.moveLead(losing, 'perdu', reason);
              notify.success(`${losing.name} → Perdu`, reason);
              setLosing(null);
            } catch (e) {
              notify.error(e);
            }
          }}
        />
      )}
    </div>
  );
}

function LostDialog({
  lead,
  onClose,
  onConfirm,
}: {
  lead: Lead;
  onClose: () => void;
  onConfirm: (r: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const preset = (LOST_REASONS as readonly string[]).includes(reason);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pourquoi {lead.name} est perdu ?</DialogTitle>
          <DialogDescription>
            Le motif sert aux analyses (prix, délais, concurrence…).
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          {LOST_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reason === r}
              onClick={() => setReason(r)}
              className={cn(
                'min-h-11 rounded-control border px-3 text-left text-sm',
                reason === r
                  ? 'border-primary bg-primary/15 text-primary-ink'
                  : 'border-border hover:border-primary/40',
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <FormField label="Autre motif">
          <Input value={preset ? '' : reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            size="lg"
            loading={saving}
            disabled={!reason.trim()}
            onClick={async () => {
              setSaving(true);
              await onConfirm(reason.trim());
              setSaving(false);
            }}
          >
            Marquer perdu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LeadSheet({
  lead,
  onClose,
  onMove,
}: {
  lead: Lead;
  onClose: () => void;
  onMove: (l: Lead, s: LeadStage) => Promise<void>;
}) {
  const navigate = useNavigate();
  const canMove = usePermission('leads.update');
  const canQuote = usePermission('quotes.create');
  const canClient = usePermission('clients.create');
  const [reminder, setReminder] = useState(false);
  const activities = useList('activities', {
    where: { lead_id: lead.id },
    orderBy: { field: 'created_at', direction: 'desc' },
  });
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetTitle className="pr-10 font-display text-lg font-semibold">{lead.name}</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">
          {PROJECT_TYPE_LABELS[lead.project_type]} · {formatMoney(lead.estimated_amount)} ·{' '}
          {lead.probability} %
        </SheetDescription>
        {canQuote && lead.client_id && (
          <Button
            size="lg"
            onClick={() => navigate(`/devis/nouveau?lead=${lead.id}&client=${lead.client_id}`)}
          >
            <FileText /> Créer le devis
          </Button>
        )}
        {!lead.client_id && canClient && (
          <Button size="lg" onClick={() => navigate(`/clients/nouveau?lead=${lead.id}`)}>
            <UserPlus /> Créer la fiche client
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="outline">
            <a href={`tel:${lead.phone.replace(/\s/g, '')}`}>
              <Phone /> Appeler
            </a>
          </Button>
          <Button variant="outline" onClick={() => setReminder(true)}>
            <CalendarPlus /> Rappel
          </Button>
        </div>
        {canMove && (
          <SelectField
            label="Étape"
            value={lead.stage}
            onChange={(v) => void onMove(lead, v as LeadStage)}
            options={LEAD_STAGES.map((s) => ({ value: s, label: LEAD_STAGE_LABELS[s] }))}
          />
        )}
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Téléphone</dt>
            <dd>{lead.phone}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Source</dt>
            <dd>{SOURCE_LABELS[lead.source]}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Clôture prévue</dt>
            <dd>{formatDate(lead.expected_close_date)}</dd>
          </div>
          {lead.lost_reason && (
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Motif de perte</dt>
              <dd className="text-danger">{lead.lost_reason}</dd>
            </div>
          )}
          {lead.notes && <p className="text-muted-foreground">{lead.notes}</p>}
        </dl>
        <div>
          <p className="mb-2 text-sm font-medium">Historique</p>
          {(activities.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune activité.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {(activities.data ?? []).map((a) => (
                <li
                  key={a.id}
                  className={a.done_at ? 'text-muted-foreground line-through' : undefined}
                >
                  {a.subject}
                </li>
              ))}
            </ul>
          )}
        </div>
        {reminder && (
          <ActivityDialog
            leadId={lead.id}
            clientId={lead.client_id}
            defaultSubject={`Rappeler ${lead.name}`}
            onClose={() => setReminder(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function NewLeadDialog({ onClose }: { onClose: () => void }) {
  const create = useCreate('leads');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+228 ');
  const [type, setType] = useState<ProjectType>('plan_travail');
  const [amount, setAmount] = useState(0);
  const [source, setSource] = useState<(typeof ACQUISITION_SOURCES)[number]>('whatsapp');
  const valid = name.trim().length >= 2 && phone.replace(/\D/g, '').length >= 8;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau prospect</DialogTitle>
          <DialogDescription>
            L'essentiel en 30 secondes ; le reste viendra au métré.
          </DialogDescription>
        </DialogHeader>
        <FormField label="Nom" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </FormField>
        <FormField label="Téléphone" required>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
          />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Projet"
            value={type}
            onChange={(v) => setType(v as ProjectType)}
            options={PROJECT_TYPES.map((t) => ({ value: t, label: PROJECT_TYPE_LABELS[t] }))}
          />
          <SelectField
            label="Source"
            value={source}
            onChange={(v) => setSource(v as typeof source)}
            options={ACQUISITION_SOURCES.map((s) => ({ value: s, label: SOURCE_LABELS[s] }))}
          />
        </div>
        <FormField label="Budget estimé">
          <NumberInput value={amount} onValueChange={setAmount} unit="FCFA" />
        </FormField>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            size="lg"
            disabled={!valid}
            loading={create.isPending}
            onClick={async () => {
              try {
                await create.mutateAsync({
                  name: name.trim(),
                  phone: phone.trim(),
                  project_type: type,
                  estimated_amount: amount,
                  source,
                  stage: 'nouveau',
                  probability: STAGE_PROBABILITY.nouveau,
                });
                notify.success(`Prospect ${name.trim()} ajouté`);
                onClose();
              } catch (e) {
                notify.error(e);
              }
            }}
          >
            Ajouter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
