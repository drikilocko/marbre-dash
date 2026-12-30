import {
  CalendarPlus,
  FileText,
  Gauge,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Can, usePermissions } from '@/auth';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  notify,
  useConfirm,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEntity, useList, useRemove, useRestore, useUpdate } from '@/data';
import {
  CLIENT_TYPE_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PROJECT_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  SOURCE_LABELS,
  type Client,
} from '@/domain';
import { formatDate, formatDateTime, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { computeClientScore, normalizeTag } from '../api/crmLogic';
import { useCrmService } from '../api/crmService';
import { ActivityDialog, ActivityList } from '../components/Activities';
import { scoreTone } from '../lib/ui';

const DAY = 86_400_000;

export default function ClientDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { can } = usePermissions();
  const client = useEntity('clients', id);
  const byClient = { where: { client_id: id } } as const;
  const quotes = useList(
    'quotes',
    { ...byClient, orderBy: { field: 'issue_date', direction: 'desc' } },
    { enabled: can('quotes.view') },
  );
  const orders = useList(
    'orders',
    { ...byClient, orderBy: { field: 'order_date', direction: 'desc' } },
    { enabled: can('orders.view') },
  );
  const invoices = useList(
    'invoices',
    { ...byClient, orderBy: { field: 'issue_date', direction: 'desc' } },
    { enabled: can('invoices.view') },
  );
  const payments = useList(
    'payments',
    { ...byClient, orderBy: { field: 'paid_at', direction: 'desc' } },
    { enabled: can('payments.view') },
  );
  const projects = useList(
    'projects',
    { ...byClient, orderBy: { field: 'planned_start', direction: 'desc' } },
    { enabled: can('projects.view') },
  );
  const activities = useList(
    'activities',
    { ...byClient, orderBy: { field: 'created_at', direction: 'desc' } },
    { enabled: can('leads.view') },
  );
  const addresses = useList('client_addresses', byClient);
  const contacts = useList('contacts', byClient);
  const documents = useList(
    'documents',
    { where: { entity: 'clients', entity_id: id } },
    { enabled: can('documents.view') },
  );
  const remove = useRemove('clients');
  const restore = useRestore('clients');
  const update = useUpdate('clients');
  const [activityOpen, setActivityOpen] = useState(false);
  const today = todayIso();

  const stats = useMemo(() => {
    const inv = (invoices.data ?? []).filter(
      (i) => i.status !== 'annulee' && i.status !== 'brouillon',
    );
    const billed = inv.reduce((s, i) => s + i.total, 0);
    const paid = inv.reduce((s, i) => s + i.amount_paid, 0);
    const late = inv.filter(
      (i) => i.status === 'en_retard' || (i.amount_paid < i.total && i.due_date < today),
    );
    const dates = [
      ...(quotes.data ?? []).map((q) => q.issue_date),
      ...inv.map((i) => i.issue_date),
      ...(activities.data ?? []).map((a) => a.created_at.slice(0, 10)),
    ].sort();
    const last = dates[dates.length - 1];
    const score = computeClientScore({
      paidRevenue: paid,
      lateInvoices: late.length,
      totalInvoices: inv.length,
      quotes: (quotes.data ?? []).length,
      acceptedQuotes: (quotes.data ?? []).filter((q) => q.status === 'accepte').length,
      daysSinceLastContact: last ? Math.floor((Date.parse(today) - Date.parse(last)) / DAY) : null,
    });
    return { billed, paid, due: billed - paid, late: late.length, score };
  }, [invoices.data, quotes.data, activities.data, today]);

  if (client.isPending) return <LoadingState rows={6} />;
  if (client.isError)
    return <ErrorState error={client.error} onRetry={() => void client.refetch()} />;
  if (!client.data)
    return (
      <EmptyState
        icon={Users}
        title="Client introuvable"
        action={
          <Button asChild variant="outline">
            <Link to="/clients">Retour aux clients</Link>
          </Button>
        }
      />
    );
  const c = client.data;

  const onDelete = async () => {
    if (
      !(await confirm({
        title: `Supprimer ${c.name} ?`,
        description: 'La fiche passe à la corbeille ; annulable juste après.',
        destructive: true,
        confirmLabel: 'Supprimer',
      }))
    )
      return;
    try {
      await remove.mutateAsync(c.id);
      notify.undoable(`${c.name} supprimé`, () => void restore.mutateAsync(c.id));
      navigate('/clients');
    } catch (e) {
      notify.error(e);
    }
  };

  const tabs: { id: string; label: string; show: boolean; count?: number; content: ReactNode }[] = [
    {
      id: 'quotes',
      label: 'Devis',
      show: can('quotes.view'),
      count: quotes.data?.length,
      content: (
        <RowList
          query={quotes}
          empty="Aucun devis"
          rows={(quotes.data ?? []).map((q) => ({
            id: q.id,
            to: `/devis/${q.id}`,
            title: q.version > 1 ? `${q.number} · V${q.version}` : q.number,
            sub: formatDate(q.issue_date),
            amount: q.total,
            badge: QUOTE_STATUS_LABELS[q.status],
          }))}
        />
      ),
    },
    {
      id: 'orders',
      label: 'Commandes',
      show: can('orders.view'),
      count: orders.data?.length,
      content: (
        <RowList
          query={orders}
          empty="Aucune commande"
          rows={(orders.data ?? []).map((o) => ({
            id: o.id,
            to: `/commandes/${o.id}`,
            title: o.number,
            sub: formatDate(o.order_date),
            amount: o.total,
          }))}
        />
      ),
    },
    {
      id: 'invoices',
      label: 'Factures',
      show: can('invoices.view'),
      count: invoices.data?.length,
      content: (
        <RowList
          query={invoices}
          empty="Aucune facture"
          rows={(invoices.data ?? []).map((i) => ({
            id: i.id,
            to: `/factures/${i.id}`,
            title: i.number,
            sub: `${formatDate(i.issue_date)} · échéance ${formatDate(i.due_date)}`,
            amount: i.total,
            badge: INVOICE_STATUS_LABELS[i.status],
            danger: i.amount_paid < i.total && i.due_date < today && i.status !== 'annulee',
          }))}
        />
      ),
    },
    {
      id: 'payments',
      label: 'Paiements',
      show: can('payments.view'),
      count: payments.data?.length,
      content: (
        <RowList
          query={payments}
          empty="Aucun paiement"
          rows={(payments.data ?? []).map((p) => ({
            id: p.id,
            to: p.invoice_id ? `/factures/${p.invoice_id}` : undefined,
            title: PAYMENT_METHOD_LABELS[p.method],
            sub: `${formatDate(p.paid_at)}${p.reference ? ` · ${p.reference}` : ''}`,
            amount: p.amount,
          }))}
        />
      ),
    },
    {
      id: 'projects',
      label: 'Chantiers',
      show: can('projects.view'),
      count: projects.data?.length,
      content: (
        <RowList
          query={projects}
          empty="Aucun chantier"
          rows={(projects.data ?? []).map((p) => ({
            id: p.id,
            to: `/projets/${p.id}`,
            title: p.name,
            sub: `${p.code} · ${p.site_address}`,
            badge: PROJECT_STATUS_LABELS[p.status],
          }))}
        />
      ),
    },
    {
      id: 'activities',
      label: 'Notes & tâches',
      show: can('leads.view'),
      count: activities.data?.length,
      content: (
        <div className="flex flex-col gap-3">
          <Can I="leads.create">
            <Button variant="outline" className="self-start" onClick={() => setActivityOpen(true)}>
              <CalendarPlus /> Note, appel ou rappel
            </Button>
          </Can>
          <ActivityList query={activities} />
        </div>
      ),
    },
    {
      id: 'documents',
      label: 'Documents',
      show: can('documents.view'),
      count: documents.data?.length,
      content: (
        <RowList
          query={documents}
          empty="Aucun document joint"
          rows={(documents.data ?? []).map((d) => ({
            id: d.id,
            title: d.name,
            sub: formatDateTime(d.created_at),
          }))}
        />
      ),
    },
  ].filter((t) => t.show);

  return (
    <div>
      <PageHeader
        title={c.name}
        icon={Users}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone="gold">{CLIENT_TYPE_LABELS[c.type]}</Badge>
            {c.status !== 'actif' && (
              <Badge>{c.status === 'prospect' ? 'Prospect' : 'Inactif'}</Badge>
            )}
            <span className="num">{c.code}</span>
            {c.company && <span>· {c.company}</span>}
          </span>
        }
        primaryAction={{
          label: 'Nouveau devis',
          icon: FileText,
          permission: 'quotes.create',
          onClick: () => navigate(`/devis/nouveau?client=${c.id}`),
        }}
        actions={
          <>
            <Button asChild variant="outline">
              <a href={`tel:${c.phone.replace(/\s/g, '')}`}>
                <Phone /> Appeler
              </a>
            </Button>
            <Can I="clients.update">
              <Button variant="outline" onClick={() => navigate(`/clients/${c.id}/modifier`)}>
                <Pencil /> Modifier
              </Button>
            </Can>
            <Can I="clients.delete">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Supprimer le client"
                onClick={() => void onDelete()}
              >
                <Trash2 />
              </Button>
            </Can>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Can I="invoices.view">
          <StatCard
            label="Facturé TTC"
            value={formatMoney(stats.billed, { compact: true })}
            loading={invoices.isPending}
          />
          <StatCard
            label="Reste dû"
            value={formatMoney(stats.due, { compact: true })}
            hint={stats.late ? `${stats.late} en retard` : undefined}
            higherIsBetter={false}
            loading={invoices.isPending}
          />
        </Can>
        <StatCard
          label="Devis"
          value={formatNumber(quotes.data?.length ?? 0)}
          loading={quotes.isPending && can('quotes.view')}
        />
        <StatCard
          label="Score"
          icon={Gauge}
          value={
            <Badge tone={scoreTone(c.score)} className="text-base">
              {formatNumber(c.score)} / 100
            </Badge>
          }
          hint={stats.score !== c.score ? `calculé : ${stats.score}` : 'à jour'}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Coordonnées</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <Info label="Téléphone" value={[c.phone, c.phone2].filter(Boolean).join(' · ')} />
              {c.email && <Info label="E-mail" value={c.email} />}
              <Info
                label="Adresse"
                value={[c.address, c.district, c.city].filter(Boolean).join(', ')}
              />
              <Info label="NIF / RCCM" value={`${c.nif ?? '—'} · ${c.rccm ?? '—'}`} />
              <Info
                label="Paiement"
                value={c.payment_terms_days ? `${c.payment_terms_days} jours` : 'Comptant'}
              />
              <Can I="invoices.view">
                <Info
                  label="Plafond de crédit"
                  value={c.credit_limit ? formatMoney(c.credit_limit) : '—'}
                />
              </Can>
              <Info label="Source" value={SOURCE_LABELS[c.source]} />
              {stats.score !== c.score && (
                <Can I="clients.update">
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 self-start"
                    onClick={async () => {
                      try {
                        await update.mutateAsync({ id: c.id, patch: { score: stats.score } });
                        notify.success(`Score mis à jour : ${stats.score}`);
                      } catch (e) {
                        notify.error(e);
                      }
                    }}
                  >
                    <RefreshCw /> Mettre le score à jour
                  </Button>
                </Can>
              )}
            </CardContent>
          </Card>
          <TagsCard client={c} />
          <Card>
            <CardHeader>
              <CardTitle>Chantiers & contacts</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {(addresses.data ?? []).map((a) => (
                <p key={a.id} className="flex gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" />
                  <span>
                    <strong>{a.label}</strong> —{' '}
                    {[a.address, a.district, a.city].filter(Boolean).join(', ')}
                  </span>
                </p>
              ))}
              {(contacts.data ?? []).map((ct) => (
                <p key={ct.id} className="flex gap-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" />
                  <span>
                    <strong>{ct.name}</strong>
                    {ct.role && ` (${ct.role})`} {ct.phone && `· ${ct.phone}`}
                  </span>
                </p>
              ))}
              {(addresses.data ?? []).length + (contacts.data ?? []).length === 0 && (
                <p className="text-muted-foreground">Aucune adresse de chantier ni contact.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0 p-4">
          {tabs.length > 0 && (
            <Tabs defaultValue={tabs[0]!.id}>
              <TabsList className="w-full justify-start">
                {tabs.map((t) => (
                  <TabsTrigger key={t.id} value={t.id}>
                    {t.label}
                    {t.count !== undefined && t.count > 0 && (
                      <span className="num text-xs text-muted-foreground">{t.count}</span>
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
              {tabs.map((t) => (
                <TabsContent key={t.id} value={t.id}>
                  {t.content}
                </TabsContent>
              ))}
            </Tabs>
          )}
        </Card>
      </div>
      {activityOpen && <ActivityDialog clientId={c.id} onClose={() => setActivityOpen(false)} />}
    </div>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || '—'}</span>
    </div>
  );
}

interface Row {
  id: string;
  to?: string;
  title: string;
  sub?: string;
  amount?: number;
  badge?: string;
  danger?: boolean;
}

function RowList({
  query,
  rows,
  empty,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  rows: Row[];
  empty: string;
}) {
  if (query.isPending) return <LoadingState rows={3} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (rows.length === 0) return <EmptyState title={empty} className="py-8" />;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => {
        const body = (
          <>
            <span className="min-w-0">
              <span className="num block truncate font-medium">{r.title}</span>
              {r.sub && (
                <span className="block truncate text-xs text-muted-foreground">{r.sub}</span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {r.amount !== undefined && <span className="num">{formatMoney(r.amount)}</span>}
              {r.badge && <Badge tone={r.danger ? 'danger' : 'neutral'}>{r.badge}</Badge>}
            </span>
          </>
        );
        return (
          <li key={r.id}>
            {r.to ? (
              <Link
                to={r.to}
                className="flex min-h-14 items-center justify-between gap-3 px-2 py-2 text-sm hover:bg-accent"
              >
                {body}
              </Link>
            ) : (
              <div className="flex min-h-14 items-center justify-between gap-3 px-2 py-2 text-sm">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TagsCard({ client }: { client: Client }) {
  const service = useCrmService();
  const { can } = usePermissions();
  const [draft, setDraft] = useState('');
  const editable = can('clients.update');
  const save = async (tags: string[]) => {
    try {
      await service.setTags(client, tags);
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Étiquettes</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {client.tags.length === 0 && (
            <span className="text-sm text-muted-foreground">Aucune étiquette.</span>
          )}
          {client.tags.map((t) => (
            <Badge key={t} tone="gold" className="gap-1 py-1">
              {t}
              {editable && (
                <button
                  type="button"
                  aria-label={`Retirer l'étiquette ${t}`}
                  className="-mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-primary/20"
                  onClick={() => void save(client.tags.filter((x) => x !== t))}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </Badge>
          ))}
        </div>
        {editable && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = normalizeTag(draft);
              if (t && !client.tags.includes(t)) void save([...client.tags, t]);
              setDraft('');
            }}
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ajouter (VIP, export…)"
              aria-label="Nouvelle étiquette"
            />
            <Button type="submit" variant="outline" size="icon" aria-label="Ajouter l'étiquette">
              <Plus />
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
