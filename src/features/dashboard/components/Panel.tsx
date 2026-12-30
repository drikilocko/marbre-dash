import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

/** Titre de section façon « Live Updates / Market Overview ». */
export function SectionHeading({
  icon: Icon,
  eyebrow,
  title,
  action,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Icon className="h-3.5 w-3.5" aria-hidden /> {eyebrow}
        </p>
        <h2 className="mt-0.5 font-display text-lg font-semibold text-foreground">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** Carte sombre et épurée des sections basses (rayon 20 px comme les cartes KPI). */
export function Panel({
  icon,
  eyebrow,
  title,
  action,
  children,
  className,
  loading,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  loading?: boolean;
}) {
  return (
    <section className={cn('glass flex flex-col gap-4 rounded-[20px] p-5 shadow-soft', className)}>
      <SectionHeading icon={icon} eyebrow={eyebrow} title={title} action={action} />
      {loading ? <Skeleton className="h-56 w-full" /> : children}
    </section>
  );
}

export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-9 items-center rounded-full border border-border/70 bg-background/50 px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
    >
      {children}
    </Link>
  );
}
