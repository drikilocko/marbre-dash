import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '@/lib/cn';

export function Progress({
  value,
  className,
  tone = 'gold',
}: {
  value: number;
  className?: string;
  tone?: 'gold' | 'success' | 'warning' | 'danger';
}) {
  const bar = {
    gold: 'bg-primary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  }[tone];
  const v = Math.max(0, Math.min(100, value));
  return (
    <ProgressPrimitive.Root
      value={v}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <ProgressPrimitive.Indicator
        className={cn('h-full rounded-full transition-[width] duration-500', bar)}
        style={{ width: `${v}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
