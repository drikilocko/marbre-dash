import {
  AlarmClock,
  Banknote,
  FileText,
  Layers,
  TrendingUp,
  Users,
  Activity,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { useTickerKpis, type TickerKpi } from './useTickerKpis';

const toneIcon: Record<TickerKpi['tone'], string> = {
  gold: 'bg-primary/15 text-primary-ink ring-primary/25',
  success: 'bg-success/15 text-success ring-success/25',
  danger: 'bg-danger/15 text-danger ring-danger/25',
  warning: 'bg-warning/15 text-warning ring-warning/25',
  info: 'bg-info/15 text-info ring-info/25',
};

const icons: Record<string, LucideIcon> = {
  ca: TrendingUp,
  cash: Banknote,
  late: AlarmClock,
  slabs: Layers,
  staff: Users,
  quotes: FileText,
};

/** « CA facturé du mois » → « CA FACTURÉ/MOIS » : libellé court façon cotation. */
function tickerLabel(label: string): string {
  return label
    .replace(/ du mois$/i, '/mois')
    .replace(/ aujourd[’']hui$/i, '/jour')
    .toUpperCase();
}

function Item({ kpi }: { kpi: TickerKpi }) {
  const Icon = icons[kpi.id] ?? Activity;
  return (
    <Link
      to={kpi.path}
      tabIndex={-1}
      className="flex h-full shrink-0 items-center gap-2.5 border-r border-foreground/[0.07] px-5 text-xs transition-colors hover:bg-foreground/[0.03]"
    >
      <span
        className={cn(
          'inline-flex h-5 w-5 items-center justify-center rounded-full ring-1',
          toneIcon[kpi.tone],
        )}
      >
        <Icon className="h-3 w-3 stroke-[2.2]" />
      </span>
      <span className="font-medium tracking-wide text-muted-foreground">
        {tickerLabel(kpi.label)}
      </span>
      <span className="num font-semibold text-foreground">{kpi.value}</span>
    </Link>
  );
}

/** Bandeau défilant d'indicateurs (pause au survol, statique si « mouvement réduit »). */
export function KpiTicker() {
  const { data } = useTickerKpis();
  if (!data?.length) return <div className="h-10 border-y border-foreground/[0.07]" aria-hidden />;
  // Les deux moitiés doivent être identiques (translateX(-50%)) et couvrir les grands écrans.
  const loop = data.length < 5 ? [...data, ...data] : data;
  return (
    <div
      className="ticker-mask group relative h-10 overflow-hidden border-y border-foreground/[0.07] bg-foreground/[0.015]"
      aria-label="Indicateurs clés"
      role="region"
    >
      <div className="flex h-full w-max animate-ticker items-center group-hover:[animation-play-state:paused]">
        {[...loop, ...loop].map((k, i) => (
          <Item key={`${k.id}-${i}`} kpi={k} />
        ))}
      </div>
      {/* Version lisible par les lecteurs d'écran */}
      <ul className="sr-only">
        {data.map((k) => (
          <li key={k.id}>
            {k.label} : {k.value}
          </li>
        ))}
      </ul>
    </div>
  );
}
