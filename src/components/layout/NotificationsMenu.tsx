import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useList, useUpdate } from '@/data/hooks';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';

const tone = {
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
} as const;

/** Centre de notifications (notifications de l'utilisateur + diffusions générales). */
export function NotificationsMenu() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { data = [] } = useList(
    'notifications',
    { orderBy: { field: 'created_at', direction: 'desc' }, limit: 30 },
    { refetchInterval: 60_000 },
  );
  const update = useUpdate('notifications');
  const mine = data.filter((n) => n.user_id === null || n.user_id === session?.user.id);
  const unread = mine.filter((n) => !n.read_at);
  const markRead = (id: string) =>
    update.mutate({ id, patch: { read_at: new Date().toISOString() } });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`Notifications (${unread.length} non lues)`}
        >
          <Bell className="!h-5 !w-5" />
          {unread.length > 0 && (
            <span className="num absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="font-display font-semibold">Notifications</span>
          {unread.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => unread.forEach((n) => markRead(n.id))}>
              <CheckCheck /> Tout lire
            </Button>
          )}
        </div>
        <ul className="scrollbar-thin max-h-[60dvh] overflow-y-auto">
          {mine.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted-foreground">
              Aucune notification.
            </li>
          )}
          {mine.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={cn(
                  'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-accent',
                  !n.read_at && 'bg-primary/5',
                )}
                onClick={() => {
                  if (!n.read_at) markRead(n.id);
                  if (n.link) navigate(n.link);
                }}
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    tone[n.level],
                    n.read_at && 'opacity-30',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-sm', !n.read_at && 'font-medium')}>
                    {n.title}
                  </span>
                  {n.body && <span className="block text-xs text-muted-foreground">{n.body}</span>}
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {formatRelative(n.created_at)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
