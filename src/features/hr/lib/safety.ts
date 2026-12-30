import { daysBetween } from './attendance';

export type ExpiryStatus = 'expired' | 'soon' | 'ok' | 'none';

/** Statut d'expiration (EPI, visite médicale, habilitation). `soonDays` : alerte anticipée. */
export function expiryStatus(
  date: string | null | undefined,
  today: string,
  soonDays = 30,
): ExpiryStatus {
  if (!date) return 'none';
  const left = daysBetween(today, date);
  if (left < 0) return 'expired';
  if (left <= soonDays) return 'soon';
  return 'ok';
}

export const EXPIRY_TONE: Record<ExpiryStatus, 'danger' | 'warning' | 'success' | 'neutral'> = {
  expired: 'danger',
  soon: 'warning',
  ok: 'success',
  none: 'neutral',
};

export function expiryLabel(date: string | null | undefined, today: string): string {
  if (!date) return 'Sans échéance';
  const left = daysBetween(today, date);
  if (left < 0) return `Expiré depuis ${-left} j`;
  if (left === 0) return "Expire aujourd'hui";
  return `Expire dans ${left} j`;
}
