import { createColumnHelper } from '@tanstack/react-table';
import { ScrollText } from 'lucide-react';
import { useMemo } from 'react';
import { DataTable, EmptyState, PageHeader } from '@/components/shared';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import { entities, type AuditLog, type EntityName } from '@/domain';
import { formatDateTime } from '@/lib/format';

const col = createColumnHelper<AuditLog>();
const ACTION: Record<AuditLog['action'], { label: string; tone: BadgeTone }> = {
  create: { label: 'Création', tone: 'success' },
  update: { label: 'Modification', tone: 'info' },
  delete: { label: 'Suppression', tone: 'danger' },
  restore: { label: 'Restauration', tone: 'warning' },
  login: { label: 'Connexion', tone: 'neutral' },
  logout: { label: 'Déconnexion', tone: 'neutral' },
  export: { label: 'Export', tone: 'gold' },
};

function summary(log: AuditLog): string {
  const v = (log.new_values ?? log.old_values) as Record<string, unknown> | null;
  if (!v) return '';
  return Object.entries(v)
    .filter(([k]) => !['id', 'created_at', 'updated_at', 'created_by', 'deleted_at'].includes(k))
    .slice(0, 3)
    .map(([k, val]) => `${k} : ${typeof val === 'object' ? JSON.stringify(val) : String(val)}`)
    .join(' · ');
}

export default function AuditPage() {
  const logs = useList('audit_logs', {
    orderBy: { field: 'created_at', direction: 'desc' },
    limit: 500,
  });
  const users = useList('users');
  const userName = useMemo(
    () => new Map((users.data ?? []).map((u) => [u.id, u.full_name])),
    [users.data],
  );
  const columns = useMemo(
    () => [
      col.accessor('created_at', {
        header: 'Date',
        cell: (c) => formatDateTime(c.getValue()),
        meta: { mobile: 'secondary' },
      }),
      col.accessor((l) => (l.user_id ? (userName.get(l.user_id) ?? '—') : 'Système'), {
        id: 'user',
        header: 'Utilisateur',
        meta: { mobile: 'primary' },
      }),
      col.accessor('action', {
        header: 'Action',
        cell: (c) => <Badge tone={ACTION[c.getValue()].tone}>{ACTION[c.getValue()].label}</Badge>,
        meta: { mobile: 'trailing', exportValue: (l) => ACTION[l.action].label },
      }),
      col.accessor((l) => entities[l.entity as EntityName]?.label.one ?? l.entity, {
        id: 'entity',
        header: 'Élément',
      }),
      col.accessor((l) => summary(l), {
        id: 'details',
        header: 'Détails',
        cell: (c) => (
          <span className="line-clamp-1 max-w-md text-muted-foreground">{c.getValue()}</span>
        ),
        meta: { mobile: 'hidden' },
      }),
    ],
    [userName],
  );
  return (
    <div>
      <PageHeader
        title="Journal d'audit"
        description="Qui a fait quoi, quand, avec l'ancienne et la nouvelle valeur."
        icon={ScrollText}
      />
      <DataTable
        data={logs.data}
        columns={columns}
        loading={logs.isPending}
        error={logs.error}
        onRetry={() => void logs.refetch()}
        exportFileName="journal-audit"
        emptyState={
          <EmptyState
            icon={ScrollText}
            title="Aucune action enregistrée"
            description="Chaque création, modification ou suppression apparaîtra ici."
          />
        }
      />
    </div>
  );
}
