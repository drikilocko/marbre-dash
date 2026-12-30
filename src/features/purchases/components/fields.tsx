import type { ReactNode } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/cn';

/**
 * Petits champs de formulaire du module (cibles tactiles 44 px).
 * NB : candidats à remonter dans src/components/shared (besoin signalé à la fondation).
 */

export const NONE = '__none';

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Choisir…',
  allowNone,
  noneLabel = 'Aucun',
  error,
  hint,
  required,
  className,
}: {
  label: ReactNode;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  options: Option[];
  placeholder?: string;
  allowNone?: boolean;
  noneLabel?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <FormField label={label} error={error} hint={hint} required={required} className={className}>
      <Select
        value={value ?? (allowNone ? NONE : '')}
        onValueChange={(v) => onChange(v === NONE ? null : v)}
      >
        <SelectTrigger>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {allowNone && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
              {o.hint && <span className="ml-2 text-xs text-muted-foreground">{o.hint}</span>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  unit,
  min = 0,
  step,
  error,
  hint,
  required,
  placeholder,
  className,
}: {
  label: ReactNode;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  unit?: string;
  min?: number;
  step?: number;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <FormField label={label} error={error} hint={hint} required={required} className={className}>
      <Input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        placeholder={placeholder}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        end={unit ? <span className="pr-3 text-xs text-muted-foreground">{unit}</span> : undefined}
      />
    </FormField>
  );
}

export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  placeholder,
  className,
  autoFocus,
}: {
  label: ReactNode;
  value: string | null | undefined;
  onChange: (v: string) => void;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <FormField label={label} error={error} hint={hint} required={required} className={className}>
      <Input
        value={value ?? ''}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );
}

/** Pastilles de choix rapide (filtres, statuts) — gros boutons tactiles. */
export function Chips<T extends string>({
  value,
  onChange,
  options,
  className,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('no-scrollbar flex gap-2 overflow-x-auto pb-1', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors md:min-h-9',
              active
                ? 'border-primary bg-primary/15 text-primary-ink'
                : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className="num rounded-full bg-muted px-1.5 text-xs">{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Ligne « libellé : valeur » des fiches. */
export function InfoRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="num text-right font-medium">{children}</span>
    </div>
  );
}
