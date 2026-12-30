import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Can } from '@/auth/Can';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface PrimaryAction {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  /** Permission requise pour afficher le bouton. */
  permission?: string | readonly string[];
  loading?: boolean;
}

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  /** UNE action principale par écran : gros bouton or. */
  primaryAction?: PrimaryAction;
  /** Actions secondaires (export, filtres…). */
  actions?: ReactNode;
  className?: string;
}

/**
 * En-tête de page. Sur téléphone, le bouton principal devient un bouton flottant
 * au-dessus de la barre d'onglets (pouce).
 */
export function PageHeader({
  title,
  description,
  icon: Icon,
  primaryAction,
  actions,
  className,
}: PageHeaderProps) {
  const ActionIcon = primaryAction?.icon;
  const button = primaryAction && (
    <Can I={primaryAction.permission ?? []}>
      <Button
        size="lg"
        onClick={primaryAction.onClick}
        loading={primaryAction.loading}
        className="hidden md:inline-flex"
      >
        {ActionIcon && <ActionIcon />}
        {primaryAction.label}
      </Button>
      <Button
        size="lg"
        onClick={primaryAction.onClick}
        loading={primaryAction.loading}
        className="fixed bottom-[calc(var(--tabbar-height)+env(safe-area-inset-bottom)+12px)] right-4 z-30 h-14 rounded-full px-5 shadow-glow md:hidden"
      >
        {ActionIcon && <ActionIcon />}
        {primaryAction.label}
      </Button>
    </Can>
  );
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <div className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-control border border-primary/25 bg-primary/10 text-primary-ink sm:flex">
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-semibold md:text-[28px]">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {(actions || button) && (
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {button}
        </div>
      )}
    </header>
  );
}
