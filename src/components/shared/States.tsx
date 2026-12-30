import { CircleExclamationPoint, Inbox, RefreshCw, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/data/repository';
import { cn } from '@/lib/cn';

/** État vide — toujours avec une action quand c'est possible. */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
        className,
      )}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary-ink">
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <p className="font-display text-base font-semibold">{title}</p>
        {description && (
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** Squelettes de chargement : `rows` lignes. */
export function LoadingState({
  rows = 5,
  className,
  label = 'Chargement…',
}: {
  rows?: number;
  className?: string;
  label?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-3 p-4', className)} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" style={{ opacity: 1 - i * 0.12 }} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Erreur avec bouton « Réessayer ». */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center',
        className,
      )}
      role="alert"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-danger/30 bg-danger/10 text-danger">
        <CircleExclamationPoint className="h-6 w-6" />
      </div>
      <div>
        <p className="font-display text-base font-semibold">Impossible de charger les données</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{errorMessage(error)}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RefreshCw /> Réessayer
        </Button>
      )}
    </div>
  );
}

/**
 * Gère les 4 états d'une requête TanStack Query en une ligne.
 * @example <QueryState query={q} empty={<EmptyState …/>}>{(rows) => <Table rows={rows}/>}</QueryState>
 */
export function QueryState<T>({
  query,
  children,
  empty,
  isEmpty = (d: T) => Array.isArray(d) && d.length === 0,
  loading,
}: {
  query: {
    data: T | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  loading?: ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <LoadingState />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data === undefined) return null;
  if (empty && isEmpty(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
