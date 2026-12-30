import { forwardRef, type SelectHTMLAttributes } from 'react';
import { inputClass } from '@/components/ui/input';
import { cn } from '@/lib/cn';

/**
 * Liste déroulante native (44 px) : sélecteur système plein écran sur téléphone,
 * compatible `register()` de React Hook Form et `FormField`.
 */
export const NativeSelect = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: readonly { value: string; label: string }[];
    placeholder?: string;
  }
>(({ options, placeholder, className, ...props }, ref) => (
  <select ref={ref} className={cn(inputClass, 'appearance-auto pr-3', className)} {...props}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
));
NativeSelect.displayName = 'NativeSelect';
