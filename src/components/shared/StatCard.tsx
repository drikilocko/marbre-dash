import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';
import { Sparkline } from './Sparkline';

interface StatCardProps {
  label: string;
  /** Valeur DÉJÀ formatée (formatMoney, formatM2…). */
  value: ReactNode;
  icon?: LucideIcon;
  /** Variation en % vs période précédente (null = non calculable). */
  delta?: number | null;
  /** Une hausse est-elle une bonne nouvelle ? (false pour créances, retards…). */
  higherIsBetter?: boolean;
  /** Série pour la sparkline. */
  trend?: number[];
  hint?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  higherIsBetter = true,
  trend,
  hint,
  loading,
  onClick,
  className,
}: StatCardProps) {
  const positive =
    delta !== null && delta !== undefined && (higherIsBetter ? delta >= 0 : delta <= 0);
  const tone = delta === null || delta === undefined ? 'primary' : positive ? 'success' : 'danger';
  const Arrow = (delta ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight;
  const Comp = onClick ? motion.button : motion.div;
  return (
    <Comp
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClick}
      className={cn('block w-full text-left', onClick && 'cursor-pointer')}
    >
      <Card interactive className={cn('flex h-full flex-col gap-3 p-4', className)}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          {Icon && (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary-ink">
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        {loading ? (
          <Skeleton className="h-8 w-2/3" />
        ) : (
          <div className="num font-display text-2xl font-semibold leading-none md:text-[26px]">
            {value}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 text-xs">
            {delta !== undefined && !loading && (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 font-medium',
                  delta === null
                    ? 'text-muted-foreground'
                    : positive
                      ? 'text-success'
                      : 'text-danger',
                )}
              >
                {delta !== null && <Arrow className="h-3.5 w-3.5" />}
                {delta === null ? 'n.c.' : formatPercent(delta, 1, true)}
              </span>
            )}
            {hint && <span className="ml-1.5 text-muted-foreground">{hint}</span>}
          </div>
          {trend && trend.length > 1 && (
            <div className="w-24 shrink-0">
              <Sparkline data={trend} tone={tone} height={32} />
            </div>
          )}
        </div>
      </Card>
    </Comp>
  );
}
