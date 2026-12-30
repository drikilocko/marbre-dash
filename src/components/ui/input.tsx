import type { LucideIcon } from 'lucide-react';
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const inputClass =
  'flex h-11 w-full rounded-control border border-input bg-background/60 px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger md:text-sm';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Icône à gauche. */
  icon?: LucideIcon;
  /** Élément à droite (bouton afficher/masquer, unité « m² », « FCFA »…). */
  end?: ReactNode;
}

/** Champ texte 44 px. `id` / `aria-*` sont toujours posés sur le vrai <input> (compatible FormField). */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', icon: Icon, end, ...props }, ref) => {
    const input = (
      <input
        ref={ref}
        type={type}
        className={cn(inputClass, 'num', Icon && 'pl-9', end && 'pr-11', className)}
        {...props}
      />
    );
    if (!Icon && !end) return input;
    return (
      <div className="relative w-full">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        )}
        {input}
        {end && <div className="absolute inset-y-0 right-0 flex items-center">{end}</div>}
      </div>
    );
  },
);
Input.displayName = 'Input';
