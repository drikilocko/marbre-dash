import { createColumnHelper } from '@tanstack/react-table';
import { Plus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable, EmptyState, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useList } from '@/data';
import { CLIENT_TYPE_LABELS, CLIENT_TYPES, SOURCE_LABELS, type Client } from '@/domain';
import { formatNumber } from '@/lib/format';
import { FilterChips } from '../components/FilterChips';
import { SelectField } from '../components/SelectField';
import { scoreTone } from '../lib/ui';

type Segment = 'all' | 'vip' | 'prospect' | 'inactif' | (typeof CLIENT_TYPES)[number];
const col = createColumnHelper<Client>();
/** Score à partir duquel un client est classé « prioritaire ». */
const VIP_SCORE = 70;

export default function ClientsPage() {
  const navigate = useNavigate();
  const [segment, setSegment] = useState<Segment>('all');
  const [tag, setTag] = useState<string>('__all');
  const clients = useList('clients', { orderBy: { field: 'name' } });

  const all = clients.data ?? [];
  const tags = useMemo(
    () =>
      [...new Set((clients.data ?? []).flatMap((c) => c.tags))].sort((a, b) =>
        a.localeCompare(b, 'fr'),
      ),
    [clients.data],
  );
  const inSegment = (c: Client) =>
    segment === 'all'
      ? c.status !== 'inactif'
      : segment === 'vip'
        ? c.score >= VIP_SCORE && c.status !== 'inactif'
        : segment === 'prospect' || segment === 'inactif'
          ? c.status === segment
          : c.type === segment;
  const rows = all.filter((c) => inSegment(c) && (tag === '__all' || c.tags.includes(tag)));

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Client',
        cell: (c) => (
          <span className="min-w-0">
            <span className="block font-medium">{c.getValue()}</span>
            {c.row.original.company && (
              <span className="block text-xs text-muted-foreground">{c.row.original.company}</span>
            )}
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor('phone', { header: 'Téléphone', meta: { mobile: 'secondary' } }),
      col.accessor((c) => CLIENT_TYPE_LABELS[c.type], {
        id: 'type',
        header: 'Type',
        meta: { mobile: 'hidden' },
      }),
      col.accessor((c) => [c.district, c.city].filter(Boolean).join(', '), {
        id: 'city',
        header: 'Ville',
        meta: { mobile: 'hidden' },
      }),
      col.accessor((c) => SOURCE_LABELS[c.source], {
        id: 'source',
        header: 'Source',
        meta: { mobile: 'hidden' },
      }),
      col.accessor((c) => c.tags.join(', '), {
        id: 'tags',
        header: 'Étiquettes',
        cell: (c) => (
          <span className="flex flex-wrap gap-1">
            {c.row.original.tags.map((t) => (
              <Badge key={t} tone="gold">
                {t}
              </Badge>
            ))}
          </span>
        ),
        meta: { mobile: 'hidden' },
      }),
      col.accessor('score', {
        header: 'Score',
        cell: (c) => <Badge tone={scoreTone(c.getValue())}>{formatNumber(c.getValue())}</Badge>,
        meta: { align: 'right', mobile: 'trailing' },
      }),
    ],
    [],
  );

  const count = (s: Segment) =>
    all.filter((c) =>
      s === 'vip'
        ? c.score >= VIP_SCORE && c.status !== 'inactif'
        : s === 'prospect'
          ? c.status === 'prospect'
          : c.type === s,
    ).length;

  return (
    <div>
      <PageHeader
        title="Clients"
        description="Fiches clients, segments et historique 360°."
        icon={Users}
        primaryAction={{
          label: 'Nouveau client',
          icon: Plus,
          permission: 'clients.create',
          onClick: () => navigate('/clients/nouveau'),
        }}
      />
      <DataTable
        data={rows}
        columns={columns}
        loading={clients.isPending}
        error={clients.error}
        onRetry={() => void clients.refetch()}
        onRowClick={(c) => navigate(`/clients/${c.id}`)}
        searchPlaceholder="Nom, téléphone, quartier…"
        exportFileName="clients"
        toolbar={
          <div className="flex w-full flex-col gap-2 lg:flex-row lg:items-center">
            <FilterChips<Segment>
              label="Segments"
              value={segment}
              onChange={setSegment}
              chips={[
                { value: 'all', label: 'Actifs' },
                { value: 'vip', label: 'Prioritaires', count: count('vip') },
                ...CLIENT_TYPES.map((t) => ({
                  value: t,
                  label: CLIENT_TYPE_LABELS[t],
                  count: count(t),
                })),
                { value: 'prospect', label: 'Prospects', count: count('prospect') },
                { value: 'inactif', label: 'Inactifs' },
              ]}
            />
            {tags.length > 0 && (
              <div className="lg:w-52">
                <SelectField
                  label={<span className="sr-only">Étiquette</span>}
                  value={tag}
                  onChange={setTag}
                  options={[
                    { value: '__all', label: 'Toutes étiquettes' },
                    ...tags.map((t) => ({ value: t, label: t })),
                  ]}
                />
              </div>
            )}
          </div>
        }
        emptyState={
          <EmptyState
            icon={Users}
            title="Aucun client dans ce segment"
            description="Changez de segment ou ajoutez un client en 3 étapes."
            action={
              <Button onClick={() => navigate('/clients/nouveau')}>
                <Plus /> Nouveau client
              </Button>
            }
          />
        }
      />
    </div>
  );
}
