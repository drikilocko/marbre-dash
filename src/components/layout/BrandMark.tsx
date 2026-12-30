import { cn } from '@/lib/cn';

/** Logo Artech (remplaçable dans les paramètres société). */
export function BrandMark({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <img src="/logo.svg" alt="" className="h-9 w-9 shrink-0 rounded-[11px]" />
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-[15px] font-bold tracking-tight">Artech</div>
          <div className="truncate text-[11px] text-muted-foreground">
            Marbrerie · Gestion intégrée
          </div>
        </div>
      )}
    </div>
  );
}
