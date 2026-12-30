// Copie locale (pas d'import entre features) — candidat au cœur partagé src/components/shared.
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

export interface Chip<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Filtres rapides « puces » (une ligne, défilable sur téléphone). */
export function FilterChips<T extends string>({
  chips,
  value,
  onChange,
  label = 'Filtres',
}: {
  chips: Chip<T>[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="no-scrollbar flex gap-2 overflow-x-auto">
      {chips.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={value === c.value}
          onClick={() => onChange(c.value)}
          className={cn(
            'inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors md:h-9',
            value === c.value
              ? 'border-primary bg-primary/15 text-primary-ink'
              : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
          )}
        >
          {c.label}
          {c.count !== undefined && (
            <span className="num rounded-full bg-muted px-1.5 text-xs">
              {formatNumber(c.count)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
