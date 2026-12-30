import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { LifeBuoy, Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, notify, PageHeader, StatCard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import { PRIORITIES, type AfterSalesTicket } from '@/domain';
import { formatDate, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { daysBetween } from '../api/planning';
import { createTicket } from '../api/service';
import { NativeSelect } from '../components/NativeSelect';
import {
  PRIORITY_LABELS,
  PRIORITY_TONES,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_TONES,
} from '../components/StatusBadges';
import { employeeName, useLookups } from '../hooks/useLookups';
import { ticketFormSchema, type TicketFormIn, type TicketFormOut } from '../schemas/forms';

const col = createColumnHelper<AfterSalesTicket>();
type Filter = 'ouverts' | 'resolus' | 'tous';
const OPEN = ['ouvert', 'planifie', 'en_cours'];

export default function SavPage() {
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const tickets = useList('after_sales_tickets', { orderBy: { field: 'opened_at', direction: 'desc' } });
  const lookups = useLookups();
  const [filter, setFilter] = useState<Filter>('ouverts');
  const [editing, setEditing] = useState<AfterSalesTicket | null>(null);
  const creating = params.get('nouveau') === '1';
  const setCreating = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set('nouveau', '1');
    else next.delete('nouveau');
    setParams(next, { replace: true });
  };

  const all = useMemo(() => tickets.data ?? [], [tickets.data]);
  const rows = useMemo(
    () =>
      filter === 'ouverts'
        ? all.filter((t) => OPEN.includes(t.status))
        : filter === 'resolus'
          ? all.filter((t) => !OPEN.includes(t.status))
          : all,
    [all, filter],
  );
  const stats = useMemo(() => {
    const open = all.filter((t) => OPEN.includes(t.status));
    const resolved = all.filter((t) => t.resolved_at);
    const avg = resolved.length
      ? resolved.reduce((s, t) => s + daysBetween(t.opened_at, t.resolved_at!), 0) / resolved.length
      : null;
    return {
      open: open.length,
      urgent: open.filter((t) => t.priority === 'urgente' || t.priority === 'haute').length,
      avg,
      cost: all.filter((t) => t.opened_at.slice(0, 4) === todayIso().slice(0, 4)).reduce((s, t) => s + t.cost, 0),
    };
  }, [all]);

  const canCosts = can('costs.view');
  const columns = useMemo(
    () =>
      [
        col.accessor('number', { header: 'N°', cell: (c) => <span className="num">{c.getValue()}</span>, meta: { mobile: 'hidden' } }),
        col.accessor('title', {
          header: 'Objet',
          cell: (c) => (
            <span className="flex flex-col">
              <span className="font-medium">{c.getValue()}</span>
              <span className="text-xs text-muted-foreground">{lookups.clientName(c.row.original.client_id)}</span>
            </span>
          ),
          meta: { mobile: 'primary' },
        }),
        col.accessor((t) => lookups.clientName(t.client_id), { id: 'client', header: 'Client', meta: { mobile: 'hidden' } }),
        col.accessor('priority', {
          header: 'Priorité',
          cell: (c) => <Badge tone={PRIORITY_TONES[c.getValue()]}>{PRIORITY_LABELS[c.getValue()]}</Badge>,
          meta: { mobile: 'secondary', exportValue: (t) => PRIORITY_LABELS[t.priority] },
        }),
        col.accessor('under_warranty', {
          header: 'Garantie',
          cell: (c) => (c.getValue() ? <Badge tone="info">Sous garantie</Badge> : <Badge>Hors garantie</Badge>),
          meta: { mobile: 'hidden', exportValue: (t) => (t.under_warranty ? 'Oui' : 'Non') },
        }),
        col.accessor('opened_at', { header: 'Ouvert le', cell: (c) => formatDate(c.getValue()), meta: { mobile: 'hidden' } }),
        col.accessor((t) => lookups.employeeLabel(t.assigned_to), { id: 'assigned', header: 'Technicien', meta: { mobile: 'hidden' } }),
        canCosts
          ? col.accessor('cost', { header: 'Coût', cell: (c) => formatMoney(c.getValue()), meta: { align: 'right', mobile: 'hidden' } })
          : null,
        col.accessor('status', {
          header: 'Statut',
          cell: (c) => <Badge tone={TICKET_STATUS_TONES[c.getValue()]}>{TICKET_STATUS_LABELS[c.getValue()]}</Badge>,
          meta: { mobile: 'trailing', exportValue: (t) => TICKET_STATUS_LABELS[t.status] },
        }),
      ].filter((c) => c !== null),
    [lookups, canCosts],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="SAV & garantie"
        description="Tickets, interventions et coûts après la pose."
        icon={LifeBuoy}
        primaryAction={{ label: 'Nouveau ticket', icon: Plus, onClick: () => setCreating(true), permission: 'sav.create' }}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Tickets ouverts" value={formatNumber(stats.open)} icon={LifeBuoy} loading={tickets.isPending} />
        <StatCard label="Urgents / hauts" value={formatNumber(stats.urgent)} loading={tickets.isPending} />
        <StatCard label="Délai moyen de résolution" value={stats.avg === null ? '—' : `${formatNumber(stats.avg, 1)} j`} loading={tickets.isPending} />
        {canCosts && <StatCard label="Coût SAV de l’année" value={formatMoney(stats.cost, { compact: true })} loading={tickets.isPending} />}
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={tickets.isPending}
        error={tickets.error}
        onRetry={() => void tickets.refetch()}
        onRowClick={can('sav.update') ? setEditing : undefined}
        exportFileName="tickets_sav"
        toolbar={
          <div className="flex gap-1" role="group" aria-label="Filtrer les tickets">
            {(
              [
                ['ouverts', 'Ouverts'],
                ['resolus', 'Résolus / clos'],
                ['tous', 'Tous'],
              ] as const
            ).map(([id, label]) => (
              <Button key={id} size="sm" variant={filter === id ? 'secondary' : 'ghost'} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {label}
              </Button>
            ))}
          </div>
        }
        emptyState={
          <EmptyState
            icon={LifeBuoy}
            title={filter === 'ouverts' ? 'Aucun ticket ouvert' : 'Aucun ticket'}
            description="Les réclamations clients après la pose apparaissent ici."
            action={can('sav.create') ? <Button variant="outline" onClick={() => setCreating(true)}><Plus /> Nouveau ticket</Button> : undefined}
          />
        }
      />
      <TicketSheet
        open={creating || editing !== null}
        ticket={editing}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setCreating(false);
          }
        }}
        lookups={lookups}
        canCosts={canCosts}
      />
    </div>
  );
}

function TicketSheet({
  open,
  ticket,
  onOpenChange,
  lookups,
  canCosts,
}: {
  open: boolean;
  ticket: AfterSalesTicket | null;
  onOpenChange: (o: boolean) => void;
  lookups: ReturnType<typeof useLookups>;
  canCosts: boolean;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const projects = useList('projects', { orderBy: { field: 'code', direction: 'desc' } });
  const defaults = useMemo<TicketFormIn>(
    () => ({
      client_id: ticket?.client_id ?? '',
      project_id: ticket?.project_id ?? '',
      title: ticket?.title ?? '',
      description: ticket?.description ?? '',
      priority: ticket?.priority ?? 'normale',
      status: ticket?.status ?? 'ouvert',
      under_warranty: ticket?.under_warranty ?? true,
      opened_at: ticket?.opened_at ?? todayIso(),
      assigned_to: ticket?.assigned_to ?? '',
      cost: ticket?.cost ?? 0,
    }),
    [ticket],
  );
  const form = useForm<TicketFormIn, unknown, TicketFormOut>({ resolver: zodResolver(ticketFormSchema), defaultValues: defaults });
  useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const clientId = form.watch('client_id');
  const clientProjects = (projects.data ?? []).filter((p) => !clientId || p.client_id === clientId);

  const submit = form.handleSubmit(async (v) => {
    try {
      const resolved = ['resolu', 'clos'].includes(v.status);
      const payload = {
        ...v,
        project_id: v.project_id ?? null,
        assigned_to: v.assigned_to ?? null,
        resolved_at: resolved ? (ticket?.resolved_at ?? todayIso()) : null,
      };
      if (ticket) await ds.repo('after_sales_tickets').update(ticket.id, payload);
      else await createTicket(ds, payload, todayIso());
      await qc.invalidateQueries({ queryKey: ['after_sales_tickets'] });
      notify.success(ticket ? 'Ticket mis à jour' : 'Ticket SAV ouvert');
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    }
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="md:max-w-lg">
        <div className="pr-10">
          <SheetTitle className="font-display text-lg font-semibold">{ticket ? `Ticket ${ticket.number}` : 'Nouveau ticket SAV'}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Réclamation, intervention et coût.</SheetDescription>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Client" required error={errors.client_id?.message}>
            <NativeSelect {...form.register('client_id')} placeholder="Choisir un client…" options={lookups.clients.map((c) => ({ value: c.id, label: c.name }))} />
          </FormField>
          <FormField label="Projet concerné">
            <NativeSelect {...form.register('project_id')} placeholder="—" options={clientProjects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
          </FormField>
          <FormField label="Objet" required error={errors.title?.message}>
            <Input placeholder="Fissure sur le plan de travail" {...form.register('title')} />
          </FormField>
          <FormField label="Description">
            <Textarea rows={3} {...form.register('description')} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Priorité">
              <NativeSelect {...form.register('priority')} options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} />
            </FormField>
            <FormField label="Statut">
              <NativeSelect {...form.register('status')} options={Object.entries(TICKET_STATUS_LABELS).map(([value, label]) => ({ value, label }))} />
            </FormField>
          </div>
          <FormField label="Technicien">
            <NativeSelect {...form.register('assigned_to')} placeholder="—" options={lookups.employees.map((e) => ({ value: e.id, label: employeeName(e) }))} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Ouvert le" error={errors.opened_at?.message}>
              <Input type="date" {...form.register('opened_at')} />
            </FormField>
            {canCosts && (
              <FormField label="Coût de l’intervention" error={errors.cost?.message}>
                <Input inputMode="numeric" {...form.register('cost')} />
              </FormField>
            )}
          </div>
          <label className="flex min-h-11 items-center justify-between gap-4 rounded-control border border-border px-4">
            <span className="text-sm font-medium">Sous garantie</span>
            <Controller control={form.control} name="under_warranty" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </label>
          <Button type="submit" size="lg" loading={isSubmitting}>
            <Save /> {ticket ? 'Enregistrer' : 'Ouvrir le ticket'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
