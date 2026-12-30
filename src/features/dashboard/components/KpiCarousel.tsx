import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { KpiCardModel } from '../hooks/kpiCards';
import { KpiCard, KpiCardSkeleton } from './KpiCard';

/**
 * Rangée de grandes cartes qui défile horizontalement (scroll-snap).
 * Bureau : la dernière carte visible est coupée à moitié, comme sur la maquette.
 * Téléphone : carrousel pleine largeur avec indicateur de position.
 */
const TRACK =
  'grid grid-flow-col auto-cols-[100%] gap-4 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:auto-cols-[calc((100%-1rem)/1.6)] lg:auto-cols-[calc((100%-2rem)/2.5)] 2xl:auto-cols-[calc((100%-3rem)/3.5)]';

export function KpiCarousel({ cards, loading }: { cards: KpiCardModel[]; loading: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const step = first ? first.offsetWidth + 16 : el.clientWidth;
    setActive(Math.round(el.scrollLeft / Math.max(1, step)));
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, cards.length, loading]);

  const scrollBy = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    el.scrollBy({
      left: dir * (first ? first.offsetWidth + 16 : el.clientWidth),
      behavior: 'smooth',
    });
  };

  const count = loading ? 4 : cards.length;

  return (
    <section aria-label="Indicateurs clés" className="relative">
      <div className="absolute -top-12 right-0 hidden gap-2 md:flex">
        <ArrowButton label="Carte précédente" disabled={edges.start} onClick={() => scrollBy(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </ArrowButton>
        <ArrowButton label="Carte suivante" disabled={edges.end} onClick={() => scrollBy(1)}>
          <ChevronRight className="h-4 w-4" />
        </ArrowButton>
      </div>

      <div
        ref={track}
        onScroll={measure}
        className={TRACK}
        tabIndex={0}
        role="region"
        aria-label="Cartes KPI, faites défiler horizontalement"
        aria-busy={loading || undefined}
      >
        {loading
          ? Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)
          : cards.map((c) => <KpiCard key={c.id} card={c} />)}
      </div>

      {count > 1 && (
        <div className="mt-3 flex justify-center gap-1.5 sm:hidden" aria-hidden>
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === active ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/40',
              )}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ArrowButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-border/70 bg-surface/70 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
    >
      {children}
    </button>
  );
}
