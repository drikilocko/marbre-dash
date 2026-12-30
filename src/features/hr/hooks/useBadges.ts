import { usePermission } from '@/auth/usePermission';
import { useCount, useList } from '@/data/hooks';
import { todayIso } from '@/lib/format';
import { addDays } from '../lib/attendance';

/** Badge « Congés » : demandes à valider (pour qui peut valider). */
export function usePendingLeavesBadge(): number | undefined {
  const can = usePermission('hr.leaves.validate');
  return useCount('leaves', { where: { status: 'en_attente' } }, { enabled: can }).data;
}

/** Badge « Employés » : contrats arrivant à échéance sous 30 jours (rôles voyant les contrats). */
export function useEndingContractsBadge(): number | undefined {
  const can = usePermission('hr.contracts.view');
  const today = todayIso();
  return useCount(
    'contracts',
    {
      where: { status: 'actif' },
      ranges: [{ field: 'end_date', gte: today, lte: addDays(today, 30) }],
    },
    { enabled: can },
  ).data;
}

/**
 * Badge « Sécurité » : EPI, visites médicales et habilitations expirés
 * (seule la remise / visite la plus récente de chaque élément compte).
 */
export function useExpiredSafetyBadge(): number | undefined {
  const can = usePermission('hr.safety.view');
  const opts = { enabled: can, staleTime: 5 * 60_000 };
  const ppe = useList('ppe_issues', undefined, opts);
  const visits = useList('medical_visits', undefined, opts);
  const trainings = useList('trainings', undefined, opts);
  if (!ppe.data || !visits.data || !trainings.data) return undefined;
  const today = todayIso();
  const count = <T>(
    rows: T[],
    key: (r: T) => string,
    issued: (r: T) => string,
    expiry: (r: T) => string | null,
  ) => {
    const latest = new Map<string, T>();
    for (const r of rows) {
      const cur = latest.get(key(r));
      if (!cur || issued(r) > issued(cur)) latest.set(key(r), r);
    }
    return [...latest.values()].filter((r) => {
      const d = expiry(r);
      return d !== null && d < today;
    }).length;
  };
  return (
    count(
      ppe.data,
      (p) => `${p.employee_id}|${p.item}`,
      (p) => p.issued_at,
      (p) => p.expiry_date,
    ) +
    count(
      visits.data,
      (v) => v.employee_id,
      (v) => v.visit_date,
      (v) => v.next_visit_date,
    ) +
    count(
      trainings.data,
      (t) => `${t.employee_id}|${t.title}`,
      (t) => t.obtained_at,
      (t) => t.expires_at,
    )
  );
}
