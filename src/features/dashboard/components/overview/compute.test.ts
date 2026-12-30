import { describe, expect, it } from 'vitest';
import {
  collectSales,
  daysBetween,
  periodVariation,
  salesSeries,
  shiftDate,
  sumWindow,
  variation,
  variationSortValue,
  type SaleEvent,
} from './compute';
import { buildRows, sortRows } from './rows';
import { stoneSwatch } from './stone';

const TODAY = '2026-12-29';
const ev = (daysAgo: number, m2: number, materialId = 'm1'): SaleEvent => ({
  materialId,
  date: shiftDate(TODAY, -daysAgo),
  m2,
});

describe('dates', () => {
  it('décale et compte les jours, y compris à travers les mois et années', () => {
    expect(shiftDate('2026-12-29', 5)).toBe('2027-01-03');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-01', '2026-12-29')).toBe(28);
  });
});

describe('collectSales', () => {
  it('ne garde que les lignes matière en m² des devis acceptés', () => {
    const quotes = [
      { id: 'q1', status: 'accepte', issue_date: '2026-12-20' },
      { id: 'q2', status: 'refuse', issue_date: '2026-12-21' },
    ];
    const lines = [
      { quote_id: 'q1', kind: 'matiere', material_id: 'm1', quantity: 12.5, unit: 'm2' },
      { quote_id: 'q1', kind: 'chant', material_id: null, quantity: 8, unit: 'ml' },
      { quote_id: 'q1', kind: 'matiere', material_id: null, quantity: 3, unit: 'm2' },
      { quote_id: 'q2', kind: 'matiere', material_id: 'm1', quantity: 40, unit: 'm2' },
      { quote_id: 'q3', kind: 'matiere', material_id: 'm1', quantity: 40, unit: 'm2' },
    ];
    expect(collectSales(lines, quotes)).toEqual([
      { materialId: 'm1', date: '2026-12-20', m2: 12.5 },
    ]);
  });
});

describe('sumWindow', () => {
  it('somme la fenêtre courante (aujourd’hui inclus) et la précédente sans chevauchement', () => {
    const events = [ev(0, 1), ev(6, 2), ev(7, 4), ev(13, 8), ev(14, 16), ev(-1, 100)];
    expect(sumWindow(events, TODAY, 7)).toBe(3);
    expect(sumWindow(events, TODAY, 7, 7)).toBe(12);
    expect(sumWindow(events, TODAY, 30)).toBe(31);
  });
});

describe('variation', () => {
  it('calcule le pourcentage par rapport à la période précédente', () => {
    expect(variation(15, 10)).toEqual({ kind: 'pct', value: 50 });
    expect(variation(5, 10)).toEqual({ kind: 'pct', value: -50 });
    expect(variation(0, 10)).toEqual({ kind: 'pct', value: -100 });
  });
  it('distingue « nouveau » et « aucune vente »', () => {
    expect(variation(4, 0)).toEqual({ kind: 'new' });
    expect(variation(0, 0)).toEqual({ kind: 'none' });
  });
  it('periodVariation compare 7 j à 7 j et 30 j à 30 j', () => {
    const events = [ev(1, 30), ev(10, 20), ev(40, 10)];
    expect(periodVariation(events, TODAY, 7)).toEqual({ kind: 'pct', value: 50 });
    expect(periodVariation(events, TODAY, 30)).toEqual({ kind: 'pct', value: 400 });
  });
  it('trie « nouveau » en tête et « aucune » en queue', () => {
    const values = [
      variationSortValue({ kind: 'none' }),
      variationSortValue({ kind: 'pct', value: -20 }),
      variationSortValue({ kind: 'new' }),
    ].sort((a, b) => b - a);
    expect(values).toEqual([Number.POSITIVE_INFINITY, -20, Number.NEGATIVE_INFINITY]);
  });
});

describe('salesSeries', () => {
  it('produit 30 points en cumul glissant sur 7 jours', () => {
    const s = salesSeries([ev(0, 2), ev(10, 5)], TODAY, 30);
    expect(s).toHaveLength(30);
    expect(s[29]).toBe(2); // aujourd'hui : seule la vente du jour
    expect(s[29 - 10]).toBe(5); // il y a 10 j : la vente de ce jour-là
    expect(s[29 - 4]).toBe(5); // il y a 4 j : encore dans la fenêtre de 7 j
    expect(s[29 - 3]).toBe(0);
  });
});

describe('buildRows / sortRows', () => {
  const materials = [
    {
      id: 'm1',
      code: 'CAL',
      name: 'Calacatta Oro',
      family: 'marbre',
      color: 'Blanc veiné or',
      sale_price_m2: 200000,
      purchase_price_m2: 145000,
    },
    {
      id: 'm2',
      code: 'NAB',
      name: 'Noir Absolu',
      family: 'granit',
      color: 'Noir',
      sale_price_m2: 90000,
      purchase_price_m2: 60000,
    },
  ];
  const slabs = [
    { material_id: 'm1', status: 'disponible', area_m2: 5.4 },
    { material_id: 'm1', status: 'reservee', area_m2: 4.6 },
    { material_id: 'm1', status: 'vendue', area_m2: 99 },
    { material_id: 'm2', status: 'disponible', area_m2: 3 },
  ];
  const rows = buildRows(materials, slabs, [ev(2, 10, 'm2'), ev(1, 3, 'm1')], TODAY);

  it('calcule stock et tranches disponibles', () => {
    expect(rows[0]).toMatchObject({ stockM2: 10, slabsAvailable: 1, sold30: 3 });
    expect(rows[1]).toMatchObject({ stockM2: 3, slabsAvailable: 1, sold30: 10 });
  });
  it('trie par ventes décroissantes puis par nom', () => {
    expect(sortRows(rows, { key: 'sold30', dir: 'desc' }).map((r) => r.id)).toEqual(['m2', 'm1']);
    expect(sortRows(rows, { key: 'name', dir: 'asc' }).map((r) => r.id)).toEqual(['m1', 'm2']);
    expect(sortRows(rows, { key: 'salePrice', dir: 'asc' }).map((r) => r.id)).toEqual(['m2', 'm1']);
  });
});

describe('stoneSwatch', () => {
  it('donne un texte sombre sur pierre claire et clair sur pierre sombre', () => {
    expect(stoneSwatch('Blanc veiné or', 'marbre').color).toBe('#1b1c20');
    expect(stoneSwatch('Noir pailleté', 'granit').color).toBe('#f5f5f5');
    expect(stoneSwatch(null, 'travertin').background).toContain('#d2b98f');
  });
});
