import { createColumnHelper } from '@tanstack/react-table';
import { FileText, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '@/auth';
import { DataTable, EmptyState, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useList } from '@/data';
import { QUOTE_STATUS_LABELS, type Quote } from '@/domain';
import { formatDate, formatMoney, formatPercent, todayIso } from '@/lib/format';
import { daysOverdue, marginTone } from '../api/pricing';
import { FilterChips } from '../components/FilterChips';
import { QuoteStatusBadge } from '../components/StatusBadge';
import { useClientIndex } from '../hooks/useLookups';
import { quoteLabel } from '../lib/labels';

type Filter = 'all' | 'brouillon' | 'envoye' | 'relancer' | 'accepte' | 'refuse';
const col = createColumnHelper<Quote>();
/** Délai après lequel un devis envoyé sans réponse est à relancer (jours). */
const FOLLOW_UP_DAYS = 7;

export default function QuotesPage() {
  const navigate = useNavigate();
  const canCosts = usePermission('costs.view');
  const [filter, setFilter] = useState<Filter>('all');
  const quotes = useList('quotes', { orderBy: [{ field: 'issue_date', direction: 'desc' }] });
  const clients = useClientIndex();
  const today = todayIso();

  const toFollow = (q: Quote) =>
    q.status === 'envoye' && daysOverdue(q.issue_date, today) >= FOLLOW_UP_DAYS;
  const rows = useMemo(() => {
    const all = quotes.data ?? [];
    if (filter === 'all') return all;
    if (filter === 'relancer') return all.filter(toFollow);
    return all.filter((q) => q.status === filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes.data, filter, today]);

  const count = (f: (q: Quote) => boolean) => (quotes.data ?? []).filter(f).length;

  const columns = useMemo(
    () => [
      col.accessor((q) => quoteLabel(q), {
        id: 'number',
        header: 'N°',
        cell: (c) => <span className="num font-medium">{c.getValue()}</span>,
        meta: { mobile: 'primary' },
      }),
      col.accessor((q) => clients.name(q.client_id), {
        id: 'client',
        header: 'Client',
        meta: { mobile: 'secondary' },
      }),
      col.accessor('issue_date', {
        header: 'Date',
        cell: (c) => formatDate(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('total', {
        header: 'Total TTC',
        cell: (c) => <span className="num">{formatMoney(c.getValue())}</span>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
      ...(canCosts
        ? [
            col.accessor(
              (q) => {
                const net = q.subtotal - q.discount;
                return net > 0 ? ((net - q.cost_total) / net) * 100 : null;
              },
              {
                id: 'margin',
                header: 'Marge',
                cell: (c) => (
                  <Badge tone={marginTone(c.getValue())}>{formatPercent(c.getValue())}</Badge>
                ),
                meta: { align: 'right', mobile: 'hidden', label: 'Marge %' },
              },
            ),
          ]
        : []),
      col.accessor('status', {
        header: 'Statut',
        cell: (c) => (
          <span className="inline-flex flex-wrap items-center gap-1">
            <QuoteStatusBadge status={c.getValue()} />
            {toFollow(c.row.original) && <Badge tone="warning">À relancer</Badge>}
          </span>
        ),
        meta: { mobile: 'hidden', exportValue: (q) => QUOTE_STATUS_LABELS[q.status] },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clients.map, canCosts, today],
  );

  return (
    <div>
      <PageHeader
        title="Devis"
        description="Chiffrez un projet en 4 étapes, suivez les réponses et convertissez en commande."
        icon={FileText}
        primaryAction={{
          label: 'Nouveau devis',
          icon: Plus,
          permission: 'quotes.create',
          onClick: () => navigate('/devis/nouveau'),
        }}
      />
      <DataTable
        data={rows}
        columns={columns}
        loading={quotes.isPending}
        error={quotes.error}
        onRetry={() => void quotes.refetch()}
        onRowClick={(q) => navigate(`/devis/${q.id}`)}
        searchable
        searchPlaceholder="Rechercher un devis, un client…"
        exportFileName="devis"
        initialSort={[{ id: 'issue_date', desc: true }]}
        toolbar={
          <FilterChips<Filter>
            value={filter}
            onChange={setFilter}
            chips={[
              { value: 'all', label: 'Tous' },
              {
                value: 'brouillon',
                label: 'Brouillons',
                count: count((q) => q.status === 'brouillon'),
              },
              { value: 'envoye', label: 'Envoyés', count: count((q) => q.status === 'envoye') },
              { value: 'relancer', label: 'À relancer', count: count(toFollow) },
              { value: 'accepte', label: 'Acceptés' },
              { value: 'refuse', label: 'Refusés' },
            ]}
          />
        }
        emptyState={
          <EmptyState
            icon={FileText}
            title="Aucun devis ici"
            description="Créez un devis : client, pièces, options, récapitulatif."
            action={
              <Button onClick={() => navigate('/devis/nouveau')}>
                <Plus /> Nouveau devis
              </Button>
            }
          />
        }
      />
    </div>
  );
}
