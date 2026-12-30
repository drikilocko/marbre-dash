import { LayoutDashboard } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/shared';
import { MarketOverview } from '../components/overview';
import { DashboardActions } from '../components/DashboardActions';
import { KpiCarousel } from '../components/KpiCarousel';
import { LiveHeader } from '../components/LiveHeader';
import { MaterialMix } from '../components/MaterialMix';
import { RevenueChart } from '../components/RevenueChart';
import { SalesFunnel } from '../components/SalesFunnel';
import {
  cashInByMonth,
  monthlyTarget,
  revenueByMonth,
  salesByFamily,
  salesFunnel,
} from '../api/kpis';
import { buildKpiCards } from '../hooks/kpiCards';
import { useDashboardData } from '../hooks/useDashboardData';

/** Tableau de bord de direction : « Activité en direct ». */
export default function DashboardPage() {
  const data = useDashboardData();
  const { access, queries: q, months, year } = data;
  const cards = buildKpiCards(data);
  const refreshing = Object.values(q).some((x) => x.isEnabled && x.isFetching);

  // CA 12 mois + objectif
  const revenue = access.invoices ? revenueByMonth(q.invoices.data ?? [], months) : [];
  const cashIn = access.payments && q.payments.data ? cashInByMonth(q.payments.data, months) : null;
  const configuredTarget = q.settings.data?.[0]?.value;
  const target = monthlyTarget(revenue, configuredTarget);
  const revenueRows = months.map((month, i) => ({
    month,
    revenue: revenue[i] ?? 0,
    cashIn: cashIn ? (cashIn[i] ?? 0) : null,
  }));

  const mix = access.quotes
    ? salesByFamily(
        q.quotes.data ?? [],
        q.quoteLines.data ?? [],
        access.stock ? (q.materials.data ?? []) : null,
        year,
      )
    : [];

  const funnel = salesFunnel(
    {
      leads: access.leads ? (q.leads.data ?? []) : null,
      quotes: access.quotes ? (q.quotes.data ?? []) : null,
      orders: access.orders ? (q.orders.data ?? []) : null,
      invoices: access.invoices ? (q.invoices.data ?? []) : null,
    },
    year,
  );
  const showFunnel = access.leads || access.quotes || access.orders || access.invoices;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 pb-8">
      <LiveHeader updatedAt={data.updatedAt} refreshing={refreshing} onRefresh={data.refetchAll} />

      {data.error ? (
        <div className="glass rounded-[20px]">
          <ErrorState error={data.error} onRetry={data.retry} />
        </div>
      ) : null}

      {!data.loading && cards.length === 0 ? (
        <div className="glass rounded-[20px]">
          <EmptyState
            icon={LayoutDashboard}
            title="Aucun indicateur pour votre rôle"
            description="Demandez à l’administrateur d’ajuster vos permissions."
          />
        </div>
      ) : (
        <KpiCarousel cards={cards} loading={data.loading && cards.length === 0} />
      )}

      <div className="h-px bg-border/70" role="separator" />

      <MarketOverview />

      <div className="grid gap-4 lg:grid-cols-3">
        {access.invoices && (
          <RevenueChart
            data={revenueRows}
            target={target}
            targetConfigured={target > 0 && configuredTarget !== undefined}
            loading={q.invoices.isLoading || q.payments.isLoading}
          />
        )}
        {access.quotes && (
          <MaterialMix
            slices={mix}
            loading={q.quotes.isLoading || q.quoteLines.isLoading || q.materials.isLoading}
          />
        )}
        {showFunnel && (
          <SalesFunnel
            steps={funnel}
            loading={
              q.leads.isLoading || q.quotes.isLoading || q.orders.isLoading || q.invoices.isLoading
            }
          />
        )}
        <DashboardActions data={data} />
      </div>
    </div>
  );
}
