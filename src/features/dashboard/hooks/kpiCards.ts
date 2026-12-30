import {
  Boxes,
  ClipboardList,
  HandCoins,
  Layers,
  Percent,
  Receipt,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { formatDate, formatM2, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import {
  availableSlabsSeries,
  cashInByMonth,
  grossMarginByMonth,
  lastDelta,
  orderBacklogSeries,
  presenceSeries,
  receivablesSeries,
  revenueByMonth,
  stockValueSeries,
} from '../api/kpis';
import type { DashboardData } from './useDashboardData';

/** Couleur d'accent d'une carte : un jeton `chart-*` du design system. */
export type KpiTone = 1 | 2 | 3 | 4 | 5 | 6;

export interface KpiPoint {
  label: string;
  value: number;
}

export interface KpiCardModel {
  id: string;
  /** Petit libellé gris en capitales (« VENTES / MOIS »). */
  eyebrow: string;
  title: string;
  icon: LucideIcon;
  tone: KpiTone;
  /** Libellé au-dessus de la grande valeur (« Montant »). */
  amountLabel: string;
  /** Valeur principale, déjà formatée. */
  display: string;
  /** Formatage court d'un point de la courbe (étiquette flottante, info-bulle). */
  formatPoint: (v: number) => string;
  delta: number | null;
  higherIsBetter: boolean;
  /** Complément affiché à côté de la variation. */
  hint?: string;
  points: KpiPoint[];
  path: string;
}

const money = (v: number) => formatMoney(v, { compact: true });
const monthLabel = (ym: string) => formatDate(`${ym}-01`, 'monthShort');

/** Construit les cartes KPI visibles par le rôle à partir des données chargées. */
export function buildKpiCards(data: DashboardData): KpiCardModel[] {
  const { access, queries: q, months, today } = data;
  const cards: KpiCardModel[] = [];
  const toPoints = (series: number[]) =>
    series.map((value, i) => ({ label: monthLabel(months[i]!), value }));

  const invoices = q.invoices.data;
  const payments = q.payments.data;

  if (access.invoices && invoices) {
    const series = revenueByMonth(invoices, months);
    cards.push({
      id: 'revenue',
      eyebrow: 'Ventes / mois',
      title: "Chiffre d'affaires",
      icon: Receipt,
      tone: 1,
      amountLabel: 'Montant HT facturé',
      display: formatMoney(series.at(-1)),
      formatPoint: money,
      delta: lastDelta(series),
      higherIsBetter: true,
      hint: 'vs mois dernier',
      points: toPoints(series),
      path: '/factures',
    });
  }

  if (access.payments && payments) {
    const series = cashInByMonth(payments, months);
    cards.push({
      id: 'cash-in',
      eyebrow: 'Trésorerie / mois',
      title: 'Encaissements',
      icon: Wallet,
      tone: 3,
      amountLabel: 'Montant encaissé',
      display: formatMoney(series.at(-1)),
      formatPoint: money,
      delta: lastDelta(series),
      higherIsBetter: true,
      hint: 'vs mois dernier',
      points: toPoints(series),
      path: '/encaissements',
    });
  }

  if (access.orders && q.orders.data) {
    const series = orderBacklogSeries(q.orders.data, months);
    cards.push({
      id: 'backlog',
      eyebrow: 'Commandes / en cours',
      title: 'Carnet de commandes',
      icon: ClipboardList,
      tone: 2,
      amountLabel: 'Montant à produire',
      display: formatMoney(series.at(-1)),
      formatPoint: money,
      delta: lastDelta(series),
      higherIsBetter: true,
      hint: 'vs fin du mois dernier',
      points: toPoints(series),
      path: '/commandes',
    });
  }

  if (access.invoices && invoices && (!access.payments || payments)) {
    const series = receivablesSeries(invoices, access.payments ? (payments ?? null) : null, months);
    cards.push({
      id: 'receivables',
      eyebrow: 'Clients / à encaisser',
      title: 'Créances clients',
      icon: HandCoins,
      tone: 4,
      amountLabel: 'Reste à encaisser',
      display: formatMoney(series.at(-1)),
      formatPoint: money,
      delta: lastDelta(series),
      higherIsBetter: false,
      hint: 'vs fin du mois dernier',
      points: toPoints(series),
      path: '/factures',
    });
  }

  if (access.costs && access.quotes && q.quotes.data) {
    const { margin, rate } = grossMarginByMonth(q.quotes.data, months);
    const currentRate = rate.at(-1);
    cards.push({
      id: 'margin',
      eyebrow: 'Rentabilité / mois',
      title: 'Marge brute',
      icon: Percent,
      tone: 5,
      amountLabel: 'Marge des devis acceptés',
      display: formatMoney(margin.at(-1)),
      formatPoint: money,
      delta: lastDelta(margin),
      higherIsBetter: true,
      hint:
        currentRate === null || currentRate === undefined
          ? 'vs mois dernier'
          : `taux ${formatPercent(currentRate, 1)}`,
      points: toPoints(margin),
      path: '/devis',
    });
  }

  if (access.costs && access.stock && q.slabs.data && q.consumables.data) {
    const { series } = stockValueSeries(q.slabs.data, q.consumables.data, months);
    cards.push({
      id: 'stock-value',
      eyebrow: 'Stock / valorisé',
      title: 'Valeur du stock',
      icon: Boxes,
      tone: 6,
      amountLabel: 'Valeur au coût',
      display: formatMoney(series.at(-1)),
      formatPoint: money,
      delta: lastDelta(series),
      higherIsBetter: true,
      hint: 'tranches + consommables',
      points: toPoints(series),
      path: '/stock/mouvements?vue=valorisation',
    });
  }

  if (access.stock && q.slabs.data) {
    const { area, count, series } = availableSlabsSeries(q.slabs.data, months);
    cards.push({
      id: 'slabs',
      eyebrow: 'Parc / tranches',
      title: 'Tranches disponibles',
      icon: Layers,
      tone: 2,
      amountLabel: 'Surface disponible',
      display: formatM2(area, 0),
      formatPoint: (v) => formatM2(v, 0),
      delta: lastDelta(series),
      higherIsBetter: true,
      hint: `${formatNumber(count)} tranches`,
      points: toPoints(series),
      path: '/stock/tranches',
    });
  }

  if (access.attendance && access.employees && q.attendances.data && q.employees.data) {
    const { today: present, dates, series } = presenceSeries(q.attendances.data, today);
    const headcount = q.employees.data.filter(
      (e) => e.status === 'actif' || e.status === 'en_conge',
    ).length;
    const values = dates.at(-1) === today ? series : [...series.slice(-11), present];
    const labels = dates.at(-1) === today ? dates : [...dates.slice(-11), today];
    cards.push({
      id: 'staff',
      eyebrow: "RH / aujourd'hui",
      title: 'Effectif présent',
      icon: Users,
      tone: 3,
      amountLabel: 'Présents / effectif',
      display: `${formatNumber(present)} / ${formatNumber(headcount)}`,
      formatPoint: (v) => formatNumber(v),
      delta: lastDelta(values),
      higherIsBetter: true,
      hint: headcount ? `taux ${formatPercent((present / headcount) * 100, 0)}` : undefined,
      points: values.map((value, i) => ({ label: formatDate(labels[i]!, 'dayMonth'), value })),
      path: '/rh/presences',
    });
  }

  return cards;
}
