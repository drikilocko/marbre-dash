import { Factory } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FormWizard, notify, PageHeader } from '@/components/shared';
import { Card } from '@/components/ui/card';
import { useList } from '@/data/hooks';
import { OPERATION_TYPES, PRIORITIES, type Priority } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import type { OperationType } from '../api/productionLogic';
import { useProductionActions } from '../api/useProductionActions';
import { Chips, NumberField, SelectField, TextField } from '../components/fields';
import { OPERATION_TYPE_LABELS, PRIORITY_LABELS, useProductionLookups } from '../components/ProductionBits';

function addDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Création d'un ordre de fabrication depuis une commande client, en 3 étapes. */
export default function WorkOrderFormPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const orders = useList('orders', {
    where: { status: ['confirmee', 'en_production'] },
    orderBy: { field: 'order_date', direction: 'desc' },
  });
  const existing = useList('work_orders', { where: { status: ['planifie', 'en_cours', 'en_pause'] } });
  const clients = useList('clients');
  const lookups = useProductionLookups();
  const { run } = useProductionActions();
  const [orderId, setOrderId] = useState<string | null>(params.get('commande'));
  const [projectId, setProjectId] = useState<string | null>(params.get('projet'));
  const [types, setTypes] = useState<OperationType[]>([...OPERATION_TYPES]);
  const [priority, setPriority] = useState<Priority>('normale');
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(addDays(todayIso(), 10));
  const [area, setArea] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const clientName = useMemo(() => {
    const m = new Map((clients.data ?? []).map((c) => [c.id, c.name]));
    return (id: string) => m.get(id) ?? '';
  }, [clients.data]);
  const withOf = useMemo(() => new Set((existing.data ?? []).map((w) => w.order_id)), [existing.data]);
  const order = (orders.data ?? []).find((o) => o.id === orderId);

  // Projet et dates déduits de la commande.
  useEffect(() => {
    if (!order) return;
    const project = lookups.projects.find((p) => p.order_id === order.id);
    if (project) setProjectId(project.id);
    if (order.expected_date && order.expected_date > todayIso()) setEnd(addDays(order.expected_date, -3));
  }, [order, lookups.projects]);

  const submit = async () => {
    setSaving(true);
    try {
      const wo = await run((a) =>
        a.createWorkOrder({
          order_id: orderId,
          project_id: projectId,
          priority,
          planned_start: start,
          planned_end: end,
          notes: notes.trim() || null,
          types,
          areaM2: area ?? undefined,
        }),
      );
      notify.success(`${wo.number} créé`, `${types.length} opération(s) planifiée(s).`);
      navigate(`/atelier/of/${wo.id}`, { replace: true });
    } catch (e) {
      notify.error(e, "Impossible de créer l'OF");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nouvel ordre de fabrication" description="La gamme d'opérations et les machines sont proposées automatiquement." icon={Factory} />
      <Card className="p-5">
        <FormWizard
          submitLabel="Créer l'OF"
          submitting={saving}
          onCancel={() => navigate('/atelier')}
          onSubmit={submit}
          steps={[
            {
              id: 'commande',
              title: 'Commande',
              validate: () => {
                const ok = Boolean(orderId || projectId);
                setError(ok ? undefined : 'Choisissez une commande ou un projet.');
                return ok;
              },
              content: (
                <>
                  <SelectField
                    label="Commande client"
                    value={orderId}
                    error={error}
                    onChange={setOrderId}
                    options={(orders.data ?? []).map((o) => ({
                      value: o.id,
                      label: `${o.number} · ${clientName(o.client_id)}`,
                      hint: withOf.has(o.id) ? 'OF en cours' : formatMoney(o.total, { compact: true }),
                    }))}
                    hint={order ? `Commandée le ${formatDate(order.order_date)} · livraison ${formatDate(order.expected_date)}` : undefined}
                  />
                  <SelectField
                    label="Projet"
                    allowNone
                    value={projectId}
                    onChange={setProjectId}
                    options={lookups.projects
                      .filter((p) => !['termine', 'annule'].includes(p.status))
                      .map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
                  />
                </>
              ),
            },
            {
              id: 'operations',
              title: 'Opérations',
              validate: () => types.length > 0,
              content: (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {OPERATION_TYPES.map((t, i) => {
                      const on = types.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setTypes((ts) =>
                              on ? ts.filter((x) => x !== t) : OPERATION_TYPES.filter((x) => x === t || ts.includes(x)),
                            )
                          }
                          className={cn(
                            'flex min-h-12 items-center gap-3 rounded-control border px-3 text-left text-sm transition-colors',
                            on ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground',
                          )}
                        >
                          <span className="num flex h-6 w-6 items-center justify-center rounded-full border border-current text-xs">{i + 1}</span>
                          {OPERATION_TYPE_LABELS[t]}
                        </button>
                      );
                    })}
                  </div>
                  <NumberField
                    label="Surface à produire"
                    unit="m²"
                    value={area}
                    onChange={setArea}
                    hint="Optionnel : ajuste les durées prévues."
                  />
                </>
              ),
            },
            {
              id: 'planning',
              title: 'Planning',
              content: (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">Priorité</span>
                    <Chips<Priority>
                      ariaLabel="Priorité"
                      value={priority}
                      onChange={setPriority}
                      options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <TextField label="Début prévu" value={start} onChange={setStart} hint="AAAA-MM-JJ" />
                    <TextField label="Fin prévue" value={end} onChange={setEnd} hint="AAAA-MM-JJ" />
                  </div>
                  <TextField label="Consignes" value={notes} onChange={setNotes} placeholder="Ex. veinage à suivre, chant demi-bosse" />
                </>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
