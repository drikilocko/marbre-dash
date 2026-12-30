import { formatDate, formatM2, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import type { ColumnKind } from '../api/reports';

/** Affichage d'une cellule de rapport selon son type (jamais de formatage manuel). */
export function formatCell(value: string | number | null | undefined, kind: ColumnKind = 'text'): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return kind === 'date' ? formatDate(value) : value;
  switch (kind) {
    case 'money':
      return formatMoney(value);
    case 'm2':
      return formatM2(value);
    case 'percent':
      return formatPercent(value);
    case 'hours':
      return `${formatNumber(value, 1)} h`;
    default:
      return formatNumber(value);
  }
}

export const isNumericKind = (kind?: ColumnKind) => !!kind && kind !== 'text' && kind !== 'date';
