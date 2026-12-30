import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSession } from '@/auth';
import { hasPermission } from '@/auth/rbac';
import { queryKeys, useDataSource } from '@/data';
import type { Activity, Client, EntityName, InputOf, Lead } from '@/domain';
import { nextClientCode, stageChangePatch, type LeadStage } from './crmLogic';

/** Opérations CRM multi-tables (au-dessus des repositories). */
export function useCrmService() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const session = useSession();

  return useMemo(() => {
    const invalidate = (...e: EntityName[]) =>
      Promise.all(e.map((x) => qc.invalidateQueries({ queryKey: queryKeys.all(x) })));
    const can = (p: string) => hasPermission(session.permissions, p);

    async function createClient(
      input: Omit<InputOf<'clients'>, 'code'>,
      extra: {
        site?: { label: string; address: string; city: string; district: string | null } | null;
        contact?: { name: string; role: string | null; phone: string | null } | null;
        fromLeadId?: string | null;
      } = {},
    ): Promise<Client> {
      const all = await ds.repo('clients').list({ includeDeleted: true });
      const client = await ds
        .repo('clients')
        .create({ ...input, code: nextClientCode(all.map((c) => c.code)) });
      if (extra.site?.address)
        await ds
          .repo('client_addresses')
          .create({ ...extra.site, client_id: client.id, is_default: true });
      if (extra.contact?.name)
        await ds
          .repo('contacts')
          .create({ ...extra.contact, client_id: client.id, is_primary: true });
      if (extra.fromLeadId && can('leads.update'))
        await ds.repo('leads').update(extra.fromLeadId, { client_id: client.id });
      await invalidate('clients', 'client_addresses', 'contacts', 'leads');
      return client;
    }

    async function moveLead(lead: Lead, to: LeadStage, lostReason?: string | null) {
      const patch = stageChangePatch(lead, to, lostReason);
      const updated = await ds.repo('leads').update(lead.id, patch);
      await invalidate('leads');
      return updated;
    }

    /** Tâche / rappel ; une notification est créée pour l'utilisateur assigné. */
    async function createActivity(input: InputOf<'activities'>): Promise<Activity> {
      const a = await ds.repo('activities').create({
        ...input,
        assigned_to: input.assigned_to ?? session.user.id,
      });
      if (a.due_at && can('notifications.create'))
        await ds.repo('notifications').create({
          user_id: a.assigned_to,
          title: `Rappel : ${a.subject}`,
          body: null,
          level: 'info',
          link: a.client_id ? `/clients/${a.client_id}` : '/agenda',
          entity: 'activities',
          entity_id: a.id,
        });
      await invalidate('activities', 'notifications');
      return a;
    }

    async function toggleActivity(a: Activity) {
      await ds
        .repo('activities')
        .update(a.id, { done_at: a.done_at ? null : new Date().toISOString() });
      await invalidate('activities');
    }

    async function setTags(client: Client, tags: string[]) {
      await ds.repo('clients').update(client.id, { tags });
      await invalidate('clients');
    }

    return { createClient, moveLead, createActivity, toggleActivity, setTags };
  }, [ds, qc, session]);
}
