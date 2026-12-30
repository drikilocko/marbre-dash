// Copie locale (pas d'import entre features) — candidat au cœur partagé src/components/shared.
import { forwardRef, useEffect, useState } from 'react';
import { Input, type InputProps } from '@/components/ui/input';

interface NumberInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (v: number) => void;
  /** Décimales autorisées (0 = entier : mm, FCFA). */
  decimals?: number;
  unit?: string;
}

/** Champ numérique tactile (clavier numérique sur téléphone), unité à droite. */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  ({ value, onValueChange, decimals = 0, unit, min = 0, ...props }, ref) => {
    const [text, setText] = useState(String(value));
    useEffect(() => {
      // Resynchronise si la valeur change de l'extérieur (pré-remplissage).
      setText((t) => (Number(t.replace(',', '.')) === value ? t : String(value)));
    }, [value]);
    return (
      <Input
        ref={ref}
        type="text"
        inputMode={decimals > 0 ? 'decimal' : 'numeric'}
        value={text}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.,-]/g, '');
          setText(raw);
          const n = Number(raw.replace(',', '.'));
          if (raw !== '' && Number.isFinite(n)) {
            const f = 10 ** decimals;
            onValueChange(Math.max(Number(min), Math.round(n * f) / f));
          } else if (raw === '') onValueChange(Number(min));
        }}
        end={unit ? <span className="pr-3 text-xs text-muted-foreground">{unit}</span> : undefined}
        {...props}
      />
    );
  },
);
NumberInput.displayName = 'NumberInput';
