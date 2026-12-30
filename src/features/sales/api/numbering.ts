/**
 * Numérotation légale continue (devis, commandes, factures, avoirs).
 * Format paramétrable (`settings.numbering`) : « FAC-{YYYY}-{####} ».
 * - {YYYY} : année du document ; {YY} : année sur 2 chiffres ;
 * - {###…} : compteur, remis à 1 chaque année, sur autant de chiffres que de « # ».
 */

export const DEFAULT_NUMBERING = {
  quote: 'DEV-{YYYY}-{####}',
  order: 'CMD-{YYYY}-{####}',
  invoice: 'FAC-{YYYY}-{####}',
  credit_note: 'AV-{YYYY}-{####}',
} as const;
export type NumberedDoc = keyof typeof DEFAULT_NUMBERING;

/** Applique le format : formatDocNumber('FAC-{YYYY}-{####}', 2026, 7) → « FAC-2026-0007 ». */
export function formatDocNumber(pattern: string, year: number, seq: number): string {
  return pattern
    .replace(/\{YYYY\}/g, String(year))
    .replace(/\{YY\}/g, String(year).slice(-2))
    .replace(/\{(#+)\}/g, (_, hashes: string) => String(seq).padStart(hashes.length, '0'));
}

/** Expression régulière qui reconnaît les numéros d'une année donnée et capture le compteur. */
export function numberMatcher(pattern: string, year: number): RegExp {
  const escaped = pattern.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const source = escaped
    .replace(/\\?\{YYYY\\?\}/g, String(year))
    .replace(/\\?\{YY\\?\}/g, String(year).slice(-2))
    .replace(/\\?\{#+\\?\}/g, '(\\d+)');
  return new RegExp(`^${source}$`);
}

/**
 * Prochain numéro de la séquence : max(compteur existant de l'année) + 1.
 * Les numéros des documents supprimés doivent être fournis (pas de réutilisation d'un numéro).
 */
export function nextDocNumber(
  pattern: string,
  existing: readonly string[],
  date: string,
): { number: string; seq: number } {
  const year = Number(date.slice(0, 4));
  const re = numberMatcher(pattern, year);
  let max = 0;
  for (const n of existing) {
    const m = re.exec(n);
    if (m?.[1]) max = Math.max(max, Number(m[1]));
  }
  const seq = max + 1;
  return { number: formatDocNumber(pattern, year, seq), seq };
}

/**
 * Vérifie qu'une liste de numéros d'une année est continue (1, 2, 3… sans trou).
 * Renvoie les compteurs manquants.
 */
export function numberingGaps(pattern: string, numbers: readonly string[], year: number): number[] {
  const re = numberMatcher(pattern, year);
  const seqs = numbers
    .map((n) => re.exec(n)?.[1])
    .filter((s): s is string => Boolean(s))
    .map(Number)
    .sort((a, b) => a - b);
  const gaps: number[] = [];
  const max = seqs[seqs.length - 1] ?? 0;
  const set = new Set(seqs);
  for (let i = 1; i <= max; i++) if (!set.has(i)) gaps.push(i);
  return gaps;
}
