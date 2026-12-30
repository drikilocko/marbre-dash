import { CalendarDays, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/shared';
import { Card } from '@/components/ui/card';
import { useList } from '@/data';
import { todayIso } from '@/lib/format';
import { ActivityDialog, ActivityList } from '../components/Activities';
import { FilterChips } from '../components/FilterChips';

type Filter = 'late' | 'today' | 'upcoming' | 'done';

/** Agenda commercial : rendez-vous de métré, relances, rappels et tâches. */
export default function AgendaPage() {
  const [filter, setFilter] = useState<Filter>('today');
  const [creating, setCreating] = useState(false);
  const activities = useList('activities', { orderBy: { field: 'due_at' } });
  const clients = useList('clients');
  const names = useMemo(
    () => new Map((clients.data ?? []).map((c) => [c.id, c.name])),
    [clients.data],
  );
  const nowIso = new Date().toISOString();
  const today = todayIso();

  const groups = useMemo(() => {
    const all = (activities.data ?? []).filter((a) => a.due_at || a.done_at);
    const open = all.filter((a) => !a.done_at && a.due_at);
    return {
      late: open.filter((a) => a.due_at! < nowIso && a.due_at!.slice(0, 10) < today),
      today: open.filter((a) => a.due_at!.slice(0, 10) === today),
      upcoming: open.filter((a) => a.due_at!.slice(0, 10) > today),
      done: all
        .filter((a) => a.done_at)
        .sort((a, b) => b.done_at!.localeCompare(a.done_at!))
        .slice(0, 50),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities.data, today]);

  return (
    <div>
      <PageHeader
        title="Agenda"
        description="Métrés, relances, rappels : cochez quand c'est fait."
        icon={CalendarDays}
        primaryAction={{
          label: 'Nouveau rappel',
          icon: Plus,
          permission: 'leads.create',
          onClick: () => setCreating(true),
        }}
      />
      <div className="mb-4">
        <FilterChips<Filter>
          value={filter}
          onChange={setFilter}
          chips={[
            { value: 'late', label: 'En retard', count: groups.late.length },
            { value: 'today', label: "Aujourd'hui", count: groups.today.length },
            { value: 'upcoming', label: 'À venir', count: groups.upcoming.length },
            { value: 'done', label: 'Faits' },
          ]}
        />
      </div>
      <Card className="p-4">
        <ActivityList
          query={{ ...activities, data: activities.data ? groups[filter] : undefined }}
          showLinks
          clientName={(id) => (id ? (names.get(id) ?? null) : null)}
        />
      </Card>
      {creating && <ActivityDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
