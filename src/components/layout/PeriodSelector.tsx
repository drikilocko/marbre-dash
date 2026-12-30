import { CalendarDays, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PERIOD_LABELS, PERIODS, type PeriodKey } from '@/lib/period';
import { useUiStore } from '@/stores/ui';

/** Sélecteur de période global : lisez-le avec `useUiStore((s) => s.period)` + `periodRange()`. */
export function PeriodSelector({ className }: { className?: string }) {
  const period = useUiStore((s) => s.period);
  const setPeriod = useUiStore((s) => s.setPeriod);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <CalendarDays /> {PERIOD_LABELS[period]} <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Période analysée</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
          {PERIODS.map((p) => (
            <DropdownMenuRadioItem key={p} value={p}>
              {PERIOD_LABELS[p]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
