import {
  computeVat,
  formatDate,
  formatDimensions,
  formatM2,
  formatMoney,
  formatPercent,
  initials,
  mmToM2,
} from './format';

describe('formatMoney', () => {
  it('formate en FCFA sans décimales avec espaces de milliers', () => {
    expect(formatMoney(1250000)).toBe('1 250 000 FCFA');
    expect(formatMoney(0)).toBe('0 FCFA');
    expect(formatMoney(999)).toBe('999 FCFA');
  });
  it('arrondit à l’unité (XOF n’a pas de décimales)', () => {
    expect(formatMoney(1234.6)).toBe('1 235 FCFA');
  });
  it('gère les négatifs et le signe explicite', () => {
    expect(formatMoney(-45000)).toBe('-45 000 FCFA');
    expect(formatMoney(45000, { signed: true })).toBe('+45 000 FCFA');
  });
  it('propose une forme compacte', () => {
    expect(formatMoney(12_500_000, { compact: true })).toBe('12,5 M FCFA');
    expect(formatMoney(250_000, { compact: true })).toBe('250 k FCFA');
  });
  it('peut omettre la devise et gère les valeurs absentes', () => {
    expect(formatMoney(1500, { withCurrency: false })).toBe('1 500');
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney(undefined)).toBe('—');
  });
});

describe('formatage métier', () => {
  it('formate les surfaces et dimensions', () => {
    expect(formatM2(12.3456)).toBe('12,35 m²');
    expect(formatDimensions(3000, 1800, 20)).toBe('3 000 × 1 800 × 20 mm');
    expect(mmToM2(3000, 1800)).toBe(5.4);
  });
  it('formate les dates métier sans décalage de jour', () => {
    expect(formatDate('2026-12-29')).toBe('29/12/2026');
    expect(formatDate('2026-01-05', 'medium')).toBe('5 janv. 2026');
  });
  it('calcule la TVA 18 % en entiers', () => {
    expect(computeVat(100000)).toEqual({ ht: 100000, vat: 18000, ttc: 118000 });
  });
  it('formate pourcentages et initiales', () => {
    expect(formatPercent(12.34, 1, true)).toBe('+12,3 %');
    expect(initials('M. Kodjo Agbodjan')).toBe('KA');
  });
});
