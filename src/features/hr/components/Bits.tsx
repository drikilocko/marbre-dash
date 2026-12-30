import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { EXPIRY_TONE, expiryLabel, expiryStatus } from '../lib/safety';
import { PAYROLL_WARNING } from '../lib/settings';

/** Avertissement permanent sur les écrans de paie. */
export function PayrollWarning({
  text = PAYROLL_WARNING,
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-3 rounded-control border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning',
        className,
      )}
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <strong className="font-semibold">Barème à valider par votre comptable.</strong>{' '}
        <span className="text-foreground/80">{text}</span>
      </span>
    </div>
  );
}

export function ExpiryBadge({ date, today }: { date: string | null | undefined; today: string }) {
  const s = expiryStatus(date, today);
  return (
    <Badge tone={EXPIRY_TONE[s]} title={date ? formatDate(date) : undefined}>
      {expiryLabel(date, today)}
    </Badge>
  );
}

/** Ligne libellé / valeur des fiches. */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border/60 py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium sm:text-right">{children ?? '—'}</dd>
    </div>
  );
}

/** Bascule de vue compacte (cartes / liste, etc.). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: ReactNode }[];
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-control border border-border bg-muted/50 p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-sm px-3 text-sm font-medium text-muted-foreground transition-colors md:min-h-8 [&_svg]:size-4',
            value === o.value && 'bg-background text-foreground shadow-sm',
          )}
        >
          {o.icon}
          <span className={o.icon ? 'sr-only sm:not-sr-only' : undefined}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}
