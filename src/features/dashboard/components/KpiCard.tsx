import { Activity, ArrowUpRight, EllipsisVertical, TrendingDown, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';
import type { KpiCardModel } from '../hooks/kpiCards';
import { KpiAreaChart } from './KpiAreaChart';
import { TONE_CLASSES } from './tones';

const CARD =
  'glass relative flex h-[320px] snap-start flex-col overflow-hidden rounded-[20px] p-5 shadow-soft';

/** « + 1,09 % » / « - 2,01 % » (espace après le signe, comme sur la maquette). */
export function formatDelta(delta: number): string {
  const sign = delta > 0 ? '+ ' : delta < 0 ? '- ' : '';
  return `${sign}${formatPercent(Math.abs(delta), 2)}`;
}

export function DeltaPill({
  delta,
  higherIsBetter,
}: {
  delta: number | null;
  higherIsBetter: boolean;
}) {
  if (delta === null)
    return (
      <span className="inline-flex h-7 items-center rounded-full bg-muted px-2.5 text-xs font-medium text-muted-foreground">
        n.c.
      </span>
    );
  const good = higherIsBetter ? delta >= 0 : delta <= 0;
  const Icon = delta >= 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        'num inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold',
        good ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {formatDelta(delta)}
    </span>
  );
}

/** Grande carte KPI façon « Live Crypto Updates », adaptée à la marbrerie. */
export function KpiCard({ card }: { card: KpiCardModel }) {
  const navigate = useNavigate();
  const tone = TONE_CLASSES[card.tone];
  const Icon = card.icon;
  const good = card.delta === null ? null : card.higherIsBetter ? card.delta >= 0 : card.delta <= 0;

  return (
    <article className={cn(CARD, 'card-hover')} aria-label={card.title}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] ring-1 ring-inset',
              tone.tile,
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {card.eyebrow}
            </p>
            <h3 className="truncate font-display text-[15px] font-semibold leading-tight text-foreground">
              {card.title}
            </h3>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-border/70 bg-background/60 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9 md:w-9"
            aria-label={`Options : ${card.title}`}
          >
            <EllipsisVertical className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => navigate(card.path)}>
              <ArrowUpRight /> Voir le détail
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="relative -ml-5 mt-6 pl-5">
        <span className={cn('absolute left-0 top-0.5 h-4 w-[3px] rounded-r-full', tone.bar)} />
        <p className="text-xs text-muted-foreground">{card.amountLabel}</p>
      </div>
      <p
        className="num mt-1 overflow-hidden whitespace-nowrap bg-gradient-to-r from-foreground from-55% to-foreground/15 bg-clip-text font-display text-[30px] font-semibold leading-tight tracking-tight text-transparent"
        title={card.display}
      >
        {card.display}
      </p>

      <div className="mt-3 flex min-w-0 items-center gap-2">
        <span
          className={cn(
            'inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-full bg-muted',
            good === null ? 'text-muted-foreground' : good ? 'text-success' : 'text-danger',
          )}
          aria-hidden
        >
          <Activity className="h-3.5 w-3.5" />
        </span>
        <DeltaPill delta={card.delta} higherIsBetter={card.higherIsBetter} />
        {card.hint && (
          <span className="truncate text-[11px] text-muted-foreground">{card.hint}</span>
        )}
      </div>

      <div className="-mx-5 -mb-5 mt-auto">
        <KpiAreaChart points={card.points} format={card.formatPoint} />
      </div>
    </article>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className={CARD} aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="h-11 w-11 rounded-[12px]" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="mt-7 h-3 w-24" />
      <Skeleton className="mt-2 h-8 w-3/4" />
      <Skeleton className="mt-3 h-7 w-28 rounded-full" />
      <Skeleton className="mt-auto h-20 w-full" />
    </div>
  );
}
