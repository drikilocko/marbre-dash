import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { hasPermission } from '@/auth/rbac';
import { useDataSource } from '@/data/DataContext';
import { formatM2, formatMoney, formatNumber, todayIso } from '@/lib/format';
import { periodRange } from '@/lib/period';

export interface TickerKpi {
  id: string;
  label: string;
  value: string;
  tone: 'gold' | 'success' | 'danger' | 'warning' | 'info';
  path: string;
}

/** KPI du bandeau défilant, filtrés selon les permissions de l'utilisateur. */
export function useTickerKpis() {
  const ds = useDataSource();
  const { session } = useAuth();
  const perms = session?.permissions ?? [];
  return useQuery({
    queryKey: ['ticker', session?.user.id ?? null],
    enabled: Boolean(session),
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<TickerKpi[]> => {
      const today = todayIso();
      const month = periodRange('month').current;
      const tasks: Promise<TickerKpi | null>[] = [];
      const can = (p: string) => hasPermission(perms, p);

      if (can('invoices.view'))
        tasks.push(
          ds
            .repo('invoices')
            .list({
              ranges: [{ field: 'issue_date', gte: month.from, lte: month.to }],
              where: { type: ['acompte', 'situation', 'finale'] },
            })
            .then((rows) => ({
              id: 'ca',
              label: 'CA facturé du mois',
              value: formatMoney(
                rows
                  .filter((r) => r.status !== 'annulee' && r.status !== 'brouillon')
                  .reduce((s, r) => s + r.subtotal, 0),
                { compact: true },
              ),
              tone: 'gold',
              path: '/factures',
            })),
        );
      if (can('payments.view'))
        tasks.push(
          ds
            .repo('payments')
            .list({ where: { paid_at: today } })
            .then((rows) => ({
              id: 'cash',
              label: 'Encaissé aujourd’hui',
              value: formatMoney(
                rows.reduce((s, r) => s + r.amount, 0),
                { compact: true },
              ),
              tone: 'success',
              path: '/encaissements',
            })),
        );
      if (can('projects.view'))
        tasks.push(
          ds
            .repo('projects')
            .list({
              where: {
                status: ['a_planifier', 'mesures', 'en_production', 'pret_pose', 'en_pose'],
              },
              ranges: [{ field: 'planned_end', lt: today }],
            })
            .then((rows) => ({
              id: 'late',
              label: 'Projets en retard',
              value: formatNumber(rows.length),
              tone: rows.length ? 'danger' : 'success',
              path: '/projets',
            })),
        );
      if (can('stock.view'))
        tasks.push(
          ds
            .repo('slabs')
            .list({ where: { status: 'disponible' } })
            .then((rows) => ({
              id: 'slabs',
              label: 'Tranches disponibles',
              value: `${formatM2(
                rows.reduce((s, r) => s + r.area_m2, 0),
                0,
              )} · ${formatNumber(rows.length)} u`,
              tone: 'info',
              path: '/stock/tranches',
            })),
        );
      if (can('hr.attendance.view') && can('hr.employees.view'))
        tasks.push(
          Promise.all([
            ds
              .repo('attendances')
              .list({ where: { work_date: today, status: ['present', 'retard'] } }),
            ds.repo('employees').count({ where: { status: ['actif', 'en_conge'] } }),
          ]).then(([present, total]) => ({
            id: 'staff',
            label: 'Effectif présent',
            value: `${formatNumber(present.length)} / ${formatNumber(total)}`,
            tone: 'warning',
            path: '/rh/presences',
          })),
        );
      if (can('quotes.view'))
        tasks.push(
          ds
            .repo('quotes')
            .list({ where: { status: 'envoye' } })
            .then((rows) => ({
              id: 'quotes',
              label: 'Devis en attente',
              value: `${formatNumber(rows.length)} · ${formatMoney(
                rows.reduce((s, r) => s + r.total, 0),
                { compact: true },
              )}`,
              tone: 'gold',
              path: '/devis',
            })),
        );
      const results = await Promise.allSettled(tasks);
      return results.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
    },
  });
}
