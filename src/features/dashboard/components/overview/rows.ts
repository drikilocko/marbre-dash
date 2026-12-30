import {
  groupByMaterial,
  periodVariation,
  salesSeries,
  sumWindow,
  variationSortValue,
  type SaleEvent,
  type Variation,
} from './compute';

interface MaterialLike {
  id: string;
  code: string;
  name: string;
  family: string;
  color: string | null;
  sale_price_m2: number;
  purchase_price_m2: number;
}

interface SlabLike {
  material_id: string;
  status: string;
  area_m2: number;
}

export interface MaterialRow {
  id: string;
  code: string;
  name: string;
  family: string;
  color: string | null;
  salePrice: number;
  purchasePrice: number;
  /** m² en stock (tranches disponibles + réservées). */
  stockM2: number;
  /** Tranches disponibles (non réservées). */
  slabsAvailable: number;
  sold30: number;
  var7: Variation;
  var30: Variation;
  spark: number[];
}

export type SortKey =
  'sold30' | 'name' | 'salePrice' | 'var7' | 'var30' | 'stockM2' | 'slabsAvailable';

export interface SortState {
  key: SortKey;
  dir: 'asc' | 'desc';
}

export function buildRows(
  materials: readonly MaterialLike[],
  slabs: readonly SlabLike[],
  sales: readonly SaleEvent[],
  today: string,
): MaterialRow[] {
  const stock = new Map<string, { m2: number; available: number }>();
  for (const s of slabs) {
    if (s.status !== 'disponible' && s.status !== 'reservee') continue;
    const cur = stock.get(s.material_id) ?? { m2: 0, available: 0 };
    cur.m2 += s.area_m2;
    if (s.status === 'disponible') cur.available += 1;
    stock.set(s.material_id, cur);
  }
  const byMaterial = groupByMaterial(sales);
  return materials.map((m) => {
    const ev = byMaterial.get(m.id) ?? [];
    const st = stock.get(m.id);
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      family: m.family,
      color: m.color,
      salePrice: m.sale_price_m2,
      purchasePrice: m.purchase_price_m2,
      stockM2: Math.round((st?.m2 ?? 0) * 100) / 100,
      slabsAvailable: st?.available ?? 0,
      sold30: sumWindow(ev, today, 30),
      var7: periodVariation(ev, today, 7),
      var30: periodVariation(ev, today, 30),
      spark: salesSeries(ev, today, 30),
    };
  });
}

function sortValue(row: MaterialRow, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return row.name;
    case 'var7':
      return variationSortValue(row.var7);
    case 'var30':
      return variationSortValue(row.var30);
    default:
      return row[key];
  }
}

/** Tri stable ; à égalité, ordre alphabétique. */
export function sortRows(rows: readonly MaterialRow[], sort: SortState): MaterialRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    let cmp: number;
    if (typeof va === 'string' && typeof vb === 'string') cmp = va.localeCompare(vb, 'fr');
    else if (va === vb) cmp = 0;
    else cmp = (va as number) < (vb as number) ? -1 : 1;
    return cmp * sign || a.name.localeCompare(b.name, 'fr');
  });
}
