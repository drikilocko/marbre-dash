// Copie locale (pas d'import entre features) — candidat au cœur partagé src/components/shared.
import type { ReactNode } from 'react';
import { FormField } from '@/components/ui/form-field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export interface SelectOption {
  value: string;
  label: ReactNode;
}

/** Liste déroulante avec libellé accessible (FormField + Select Radix). */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Choisir…',
  error,
  hint,
  required,
  className,
  disabled,
}: {
  label: ReactNode;
  value: string | null | undefined;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value ?? undefined} onValueChange={onChange} disabled={disabled}>
      <FormField label={label} error={error} hint={hint} required={required} className={className}>
        <SelectTrigger>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
      </FormField>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
