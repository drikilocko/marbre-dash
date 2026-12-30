import { Gem, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';

/** Temps relatif court : « à l'instant », « il y a 2 min », « il y a 1 h ». */
export function relativeUpdate(at: number | null, now: number): string {
  if (!at) return 'en cours…';
  const sec = Math.max(0, Math.round((now - at) / 1000));
  if (sec < 45) return "à l'instant";
  if (sec < 3600) return `il y a ${Math.max(1, Math.round(sec / 60))} min`;
  return formatRelative(new Date(at), new Date(now));
}

/** Pilule « Dernière mise à jour » + grand titre « Activité en direct ». */
export function LiveHeader({
  updatedAt,
  refreshing,
  onRefresh,
}: {
  updatedAt: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => setNow(Date.now()), [updatedAt]);

  return (
    <header className="flex flex-col items-start gap-3">
      <button
        type="button"
        onClick={onRefresh}
        title="Actualiser les données"
        className="group inline-flex min-h-8 items-center gap-2 rounded-full border border-border/70 bg-surface/60 px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
        </span>
        <span>
          Dernière mise à jour :{' '}
          <span className="text-foreground/80">{relativeUpdate(updatedAt, now)}</span>
        </span>
        <RefreshCw
          className={cn(
            'h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100',
            refreshing && 'animate-spin opacity-100',
          )}
          aria-hidden
        />
      </button>
      <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-tight text-foreground md:text-[40px]">
        Activité en
        <br />
        direct{' '}
        <Gem
          className="inline-block h-6 w-6 -translate-y-1 text-primary md:h-7 md:w-7"
          aria-hidden
        />
      </h1>
    </header>
  );
}
