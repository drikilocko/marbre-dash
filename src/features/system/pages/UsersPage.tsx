import { createColumnHelper } from '@tanstack/react-table';
import { UserCog } from 'lucide-react';
import { useMemo } from 'react';
import { DataTable, PageHeader } from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import type { User } from '@/domain';
import { formatDateTime } from '@/lib/format';

const col = createColumnHelper<User>();

export default function UsersPage() {
  const users = useList('users', { orderBy: { field: 'full_name' } });
  const roles = useList('roles');
  const roleName = useMemo(
    () => new Map((roles.data ?? []).map((r) => [r.id, r.name])),
    [roles.data],
  );

  const columns = useMemo(
    () => [
      col.accessor('full_name', {
        header: 'Nom',
        cell: (c) => (
          <span className="flex items-center gap-3">
            <Avatar name={c.getValue()} className="h-8 w-8" />
            <span className="font-medium">{c.getValue()}</span>
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor('email', { header: 'E-mail', meta: { mobile: 'secondary' } }),
      col.accessor((u) => roleName.get(u.role_id) ?? '—', {
        id: 'role',
        header: 'Rôle',
        cell: (c) => <Badge tone="gold">{c.getValue()}</Badge>,
        meta: { mobile: 'trailing' },
      }),
      col.accessor('is_active', {
        header: 'Statut',
        cell: (c) =>
          c.getValue() ? <Badge tone="success">Actif</Badge> : <Badge>Désactivé</Badge>,
        meta: { mobile: 'hidden', exportValue: (u) => (u.is_active ? 'Actif' : 'Désactivé') },
      }),
      col.accessor('last_login_at', {
        header: 'Dernière connexion',
        cell: (c) => formatDateTime(c.getValue()),
        meta: { mobile: 'hidden' },
      }),
    ],
    [roleName],
  );

  return (
    <div>
      <PageHeader
        title="Utilisateurs"
        description="Comptes ayant accès à l'application et leur rôle."
        icon={UserCog}
      />
      <DataTable
        data={users.data}
        columns={columns}
        loading={users.isPending}
        error={users.error}
        onRetry={() => void users.refetch()}
        exportFileName="utilisateurs"
      />
    </div>
  );
}
