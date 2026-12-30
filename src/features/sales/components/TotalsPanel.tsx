import { Can } from '@/auth';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatM2, formatMl, formatMoney, formatPercent } from '@/lib/format';
import { marginTone, type QuoteTotals } from '../api/pricing';

/** Récapitulatif des montants ; coût et marge uniquement avec `costs.view`. */
export function TotalsPanel({
  totals,
  vatLabel,
  className,
  compact,
}: {
  totals: QuoteTotals;
  vatLabel?: string;
  className?: string;
  compact?: boolean;
}) {
  const row = (label: string, value: string, strong = false) => (
    <div className={cn('flex items-center justify-between gap-4', strong && 'text-base')}>
      <dt className={strong ? 'font-semibold' : 'text-muted-foreground'}>{label}</dt>
      <dd className={cn('num', strong && 'font-display text-lg font-semibold')}>{value}</dd>
    </div>
  );
  return (
    <dl className={cn('flex flex-col gap-2 text-sm', className)}>
      {!compact && (totals.area_m2 > 0 || totals.edge_ml > 0) && (
        <>
          {row('Surface des pièces', formatM2(totals.area_m2))}
          {row('Chants façonnés', formatMl(totals.edge_ml))}
        </>
      )}
      {row('Total HT', formatMoney(totals.subtotal))}
      {totals.discount > 0 && row('Remise', `- ${formatMoney(totals.discount)}`)}
      {totals.discount > 0 && row('Net HT', formatMoney(totals.net))}
      {row(vatLabel ?? `TVA ${totals.tax_rate} %`, formatMoney(totals.tax_amount))}
      <div className="my-1 border-t border-border" />
      {row('Total TTC', formatMoney(totals.total), true)}
      <Can I="costs.view">
        <div className="mt-2 flex flex-col gap-2 rounded-control border border-primary/20 bg-primary/5 p-3">
          {row('Coût de revient', formatMoney(totals.cost_total))}
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Marge brute</dt>
            <dd className="flex items-center gap-2">
              <span className="num">{formatMoney(totals.margin)}</span>
              <Badge tone={marginTone(totals.margin_rate)}>
                {formatPercent(totals.margin_rate)}
              </Badge>
            </dd>
          </div>
        </div>
      </Can>
    </dl>
  );
}
