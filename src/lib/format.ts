/**
 * Formatage localisé (fr-TG) — FCFA sans décimales, fuseau Africa/Lome.
 * Tous les écrans DOIVENT passer par ces fonctions (jamais de toFixed / toLocaleString à la main).
 */
export const LOCALE = 'fr-FR';
export const TIMEZONE = 'Africa/Lome';
export const CURRENCY_LABEL = 'FCFA';
export const DEFAULT_VAT_RATE = 18;

/** Espace fine insécable utilisée comme séparateur de milliers → remplacée par une espace classique pour la lisibilité/l'export. */
const normalizeSpaces = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

const intFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** 1250000 → « 1 250 000 FCFA ». Arrondi à l'unité (XOF n'a pas de décimales). */
export function formatMoney(
  amount: number | null | undefined,
  options: { withCurrency?: boolean; compact?: boolean; signed?: boolean } = {},
): string {
  const { withCurrency = true, compact = false, signed = false } = options;
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const value = Math.round(amount);
  let body: string;
  if (compact && Math.abs(value) >= 1_000_000) {
    const m = value / 1_000_000;
    body = `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: Math.abs(m) >= 100 ? 0 : 1 }).format(m)} M`;
  } else if (compact && Math.abs(value) >= 10_000) {
    body = `${intFormatter.format(Math.round(value / 1000))} k`;
  } else {
    body = intFormatter.format(value);
  }
  body = normalizeSpaces(body);
  if (signed && value > 0) body = `+${body}`;
  // Intl utilise le signe moins typographique U+2212 dans certaines versions : on normalise.
  body = body.replace('\u2212', '-');
  return withCurrency ? `${body} ${CURRENCY_LABEL}` : body;
}

/** Nombre entier ou décimal localisé : 1234.5 → « 1 234,5 ». */
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return normalizeSpaces(
    new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value),
  );
}

/** Surface : 12.3456 → « 12,35 m² ». */
export function formatM2(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${formatNumber(value, decimals)} m²`;
}

/** Mètre linéaire : « 4,20 ml ». */
export function formatMl(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${formatNumber(value, decimals)} ml`;
}

/** Dimensions en mm → « 3 000 × 1 800 × 20 mm ». */
export function formatDimensions(...mm: (number | null | undefined)[]): string {
  const parts = mm.filter((v): v is number => typeof v === 'number');
  if (!parts.length) return '—';
  return `${parts.map((v) => formatNumber(v)).join(' × ')} mm`;
}

/** mm × mm → m² (arrondi 0,01). */
export function mmToM2(lengthMm: number, widthMm: number): number {
  return Math.round((lengthMm * widthMm) / 10_000) / 100;
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 1,
  signed = false,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const s = `${formatNumber(value, decimals)} %`;
  return signed && value > 0 ? `+${s}` : s;
}

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  // Date métier « YYYY-MM-DD » : interprétée à midi UTC pour éviter tout décalage de jour.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00Z`);
  return new Date(value);
}

const DATE_STYLES = {
  short: { day: '2-digit', month: '2-digit', year: 'numeric' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  monthShort: { month: 'short' },
  dayMonth: { day: 'numeric', month: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof DATE_STYLES;

/** « 29/12/2026 » (short), « 29 déc. 2026 » (medium), « mardi 29 décembre 2026 » (long). */
export function formatDate(
  value: string | Date | null | undefined,
  style: DateStyle = 'short',
): string {
  if (!value) return '—';
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_STYLES[style], timeZone: TIMEZONE }).format(d);
}

/** « 29/12/2026 14:05 ». */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIMEZONE,
  }).format(d);
}

/** « il y a 3 jours », « dans 2 h ». */
export function formatRelative(
  value: string | Date | null | undefined,
  now: Date = new Date(),
): string {
  if (!value) return '—';
  const d = toDate(value);
  const diffSec = Math.round((d.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), 'day');
  if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), 'month');
  return rtf.format(Math.round(diffSec / (86400 * 365)), 'year');
}

/** Date du jour à Lomé « YYYY-MM-DD ». */
export function todayIso(now: Date = new Date()): string {
  // Lomé = UTC+0 toute l'année, mais on passe par Intl pour rester correct si le poste est mal réglé.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts;
}

/** Calcul TVA sur un montant HT entier. */
export function computeVat(
  amountHt: number,
  rate = DEFAULT_VAT_RATE,
): { ht: number; vat: number; ttc: number } {
  const vat = Math.round((amountHt * rate) / 100);
  return { ht: Math.round(amountHt), vat, ttc: Math.round(amountHt) + vat };
}

/** Initiales : « Kodjo Agbodjan » → « KA ». */
export function initials(name: string): string {
  return name
    .replace(/^(M\.|Mme)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}
