import { CircleCheck, ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

export interface ActionItem {
  id: string;
  to: string;
  primary: string;
  secondary?: string;
  trailing?: ReactNode;
  /** Couleur du texte de droite. */
  tone?: 'danger' | 'warning' | 'muted' | 'default';
}

const TRAILING: Record<NonNullable<ActionItem['tone']>, string> = {
  danger: 'text-danger',
  warning: 'text-warning',
  muted: 'text-muted-foreground',
  default: 'text-foreground',
};

/** Liste d'action compacte : 5 lignes au plus, chaque ligne mène à la fiche, « Tout voir » au module. */
export function ActionList({
  icon: Icon,
  title,
  items,
  total,
  allPath,
  emptyText,
  loading,
  tone = 'warning',
}: {
  icon: LucideIcon;
  title: string;
  items: ActionItem[];
  /** Nombre total d'éléments (la liste n'en montre que 5). */
  total?: number;
  allPath: string;
  emptyText: string;
  loading?: boolean;
  tone?: 'danger' | 'warning' | 'info' | 'gold';
}) {
  const count = total ?? items.length;
  const badge = {
    danger: 'bg-danger/15 text-danger',
    warning: 'bg-warning/15 text-warning',
    info: 'bg-info/15 text-info',
    gold: 'bg-primary/15 text-primary-ink',
  }[tone];

  return (
    <section className="glass flex flex-col rounded-[20px] p-4 shadow-soft">
      <header className="flex items-center justify-between gap-2 px-1 pb-2">
        <h3 className="flex min-w-0 items-center gap-2 font-display text-sm font-semibold">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <span className="truncate">{title}</span>
        </h3>
        {!loading && count > 0 && (
          <span className={cn('num rounded-full px-2 py-0.5 text-xs font-semibold', badge)}>
            {formatNumber(count)}
          </span>
        )}
      </header>

      {loading ? (
        <div className="flex flex-col gap-2 p-1" aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="flex items-center gap-2 px-1 py-4 text-sm text-muted-foreground">
          <CircleCheck className="h-4 w-4 text-success" aria-hidden /> {emptyText}
        </p>
      ) : (
        <ul className="flex flex-col">
          {items.slice(0, 5).map((it) => (
            <li key={it.id}>
              <Link
                to={it.to}
                className="flex min-h-12 items-center gap-3 rounded-[12px] px-2 py-1.5 transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{it.primary}</span>
                  {it.secondary && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {it.secondary}
                    </span>
                  )}
                </span>
                {it.trailing !== undefined && (
                  <span
                    className={cn(
                      'num shrink-0 text-right text-xs font-medium',
                      TRAILING[it.tone ?? 'default'],
                    )}
                  >
                    {it.trailing}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!loading && count > 0 && (
        <Link
          to={allPath}
          className="mt-1 flex min-h-11 items-center justify-center gap-1 rounded-[12px] text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Tout voir <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
    </section>
  );
}
