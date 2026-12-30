/**
 * Solde de tout compte — calcul indicatif, paramétrable, À VALIDER PAR LE COMPTABLE.
 * Les indemnités légales (préavis, licenciement) dépendent du motif, de l'ancienneté et de la
 * convention collective : elles sont SAISIES, jamais inventées.
 */
export interface FinalSettlementInput {
  base_salary: number;
  working_days_per_month: number;
  /** Jours travaillés dans le dernier mois non encore payés. */
  days_worked_last_month: number;
  /** Jours de congés acquis et non pris. */
  leave_days_remaining: number;
  /** Indemnité de préavis (saisie). */
  notice_indemnity?: number;
  /** Indemnité de licenciement / fin de contrat (saisie). */
  severance_indemnity?: number;
  /** Autres sommes dues (primes, heures sup restant dues). */
  other_due?: number;
  /** Avances et prêts restant dus, retenus sur le solde. */
  outstanding_advances?: number;
}

export interface SettlementLine {
  label: string;
  amount: number;
  kind: 'gain' | 'retenue';
}

export function computeFinalSettlement(input: FinalSettlementInput): {
  lines: SettlementLine[];
  total: number;
  daily_rate: number;
} {
  const daily = input.base_salary / Math.max(1, input.working_days_per_month);
  const lines: SettlementLine[] = [];
  const add = (label: string, amount: number, kind: 'gain' | 'retenue' = 'gain') => {
    const v = Math.round(Math.max(0, amount));
    if (v > 0) lines.push({ label, amount: v, kind });
  };
  add(
    `Salaire du dernier mois (${input.days_worked_last_month} j)`,
    daily * input.days_worked_last_month,
  );
  add(
    `Indemnité compensatrice de congés (${input.leave_days_remaining} j)`,
    daily * Math.max(0, input.leave_days_remaining),
  );
  add('Indemnité de préavis', input.notice_indemnity ?? 0);
  add('Indemnité de fin de contrat / licenciement', input.severance_indemnity ?? 0);
  add('Autres sommes dues', input.other_due ?? 0);
  add('Avances et prêts restant dus', input.outstanding_advances ?? 0, 'retenue');
  const total = lines.reduce((s, l) => s + (l.kind === 'gain' ? l.amount : -l.amount), 0);
  return { lines, total, daily_rate: Math.round(daily) };
}

/** Ancienneté lisible : « 3 ans et 4 mois ». */
export function seniority(hireDate: string, at: string): string {
  const [y1, m1, d1] = hireDate.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = at.split('-').map(Number) as [number, number, number];
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months < 0) months = 0;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years) parts.push(`${years} an${years > 1 ? 's' : ''}`);
  if (rest || !years) parts.push(`${rest} mois`);
  return parts.join(' et ');
}
