import type { EntityOf } from '@/domain';
import {
  computeCmup,
  consumableLevel,
  nextCode,
  nextCodes,
  offcutFits,
  parseScannedCode,
  searchOffcuts,
  slabArea,
  slabQrPayload,
  stockAreaByMaterial,
  stockValuation,
} from './stockLogic';
import { dataCodewords, encodeQr, formatBits, rsDivisor, rsRemainder } from './qr';

const base = {
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  created_by: null,
  deleted_at: null,
};

function offcut(p: Partial<EntityOf<'offcuts'>> & { id: string; length_mm: number; width_mm: number }) {
  return {
    ...base,
    code: p.id.toUpperCase(),
    material_id: 'm1',
    slab_id: null,
    thickness_mm: 20,
    area_m2: slabArea(p.length_mm, p.width_mm),
    location_id: null,
    status: 'disponible',
    notes: null,
    ...p,
  } as EntityOf<'offcuts'>;
}

function slab(p: Partial<EntityOf<'slabs'>> & { id: string }) {
  return {
    ...base,
    code: p.id,
    material_id: 'm1',
    block_id: null,
    lot: 'L1',
    length_mm: 3000,
    width_mm: 1800,
    thickness_mm: 20,
    area_m2: 5.4,
    finish: 'poli',
    location_id: null,
    status: 'disponible',
    reserved_project_id: null,
    unit_cost: 0,
    photo_url: null,
    received_at: null,
    ...p,
  } as EntityOf<'slabs'>;
}

describe('surfaces (m²)', () => {
  it('calcule les m² d’une tranche L × l en mm, arrondis à 0,01', () => {
    expect(slabArea(3000, 1800)).toBe(5.4);
    expect(slabArea(2950, 1730)).toBe(5.1); // 5,1035
    expect(slabArea(600, 400)).toBe(0.24);
    expect(slabArea(0, 1800)).toBe(0);
  });
});

describe('CMUP', () => {
  it('pondère le stock existant et l’entrée', () => {
    // 10 m² à 50 000 + 30 m² à 60 000 → 57 500
    expect(computeCmup(10, 50_000, 30, 60_000)).toBe(57_500);
  });
  it('stock vide : CMUP = coût de l’entrée', () => {
    expect(computeCmup(0, 45_000, 12, 52_000)).toBe(52_000);
  });
  it('arrondit au FCFA', () => {
    expect(computeCmup(3, 10_000, 1, 10_001)).toBe(10_000);
    expect(computeCmup(1, 1, 2, 2)).toBe(2); // 1,67 → 2
  });
  it('valorise le stock de tranches en stock uniquement', () => {
    const slabs = [
      slab({ id: 'a', area_m2: 5 }),
      slab({ id: 'b', area_m2: 3, status: 'reservee' }),
      slab({ id: 'c', area_m2: 4, status: 'vendue' }),
    ];
    expect(stockAreaByMaterial(slabs).get('m1')).toBe(8);
    const material = { ...base, id: 'm1', cmup_m2: 50_000 } as EntityOf<'materials'>;
    const consumable = { ...base, id: 'c1', quantity: 4, unit_cost: 2_500 } as EntityOf<'consumables'>;
    const v = stockValuation([material], slabs, [consumable]);
    expect(v.slabsTotal).toBe(400_000);
    expect(v.consumablesTotal).toBe(10_000);
    expect(v.total).toBe(410_000);
  });
});

describe('recherche de chutes', () => {
  const list = [
    offcut({ id: 'ch-1', length_mm: 1200, width_mm: 600 }),
    offcut({ id: 'ch-2', length_mm: 700, width_mm: 450 }),
    offcut({ id: 'ch-3', length_mm: 500, width_mm: 300 }),
    offcut({ id: 'ch-4', length_mm: 900, width_mm: 500, thickness_mm: 30 }),
    offcut({ id: 'ch-5', length_mm: 800, width_mm: 700, material_id: 'm2' }),
    offcut({ id: 'ch-6', length_mm: 1500, width_mm: 900, status: 'utilisee' }),
  ];

  it('trouve les chutes d’au moins 600 × 400, la plus petite d’abord', () => {
    const r = searchOffcuts(list, { minLength: 600, minWidth: 400 });
    expect(r.map((o) => o.code)).toEqual(['CH-2', 'CH-4', 'CH-5', 'CH-1']);
  });
  it('filtre par matière et épaisseur', () => {
    expect(
      searchOffcuts(list, { minLength: 600, minWidth: 400, materialId: 'm1', thicknessMm: 20 }).map(
        (o) => o.code,
      ),
    ).toEqual(['CH-2', 'CH-1']);
  });
  it('accepte une pièce tournée de 90° sauf si la rotation est interdite', () => {
    expect(offcutFits({ length_mm: 700, width_mm: 450 }, 400, 650)).toBe(true);
    expect(offcutFits({ length_mm: 700, width_mm: 450 }, 400, 650, false)).toBe(false);
  });
  it('ignore les chutes utilisées, sauf si demandé', () => {
    expect(searchOffcuts(list, { minLength: 1400 })).toHaveLength(0);
    expect(searchOffcuts(list, { minLength: 1400, statuses: ['utilisee'] })).toHaveLength(1);
  });
});

describe('codes et QR', () => {
  it('génère les codes séquentiels', () => {
    expect(nextCode(['TR-00012', 'TR-00003', 'CH-0099'], 'TR', 5)).toBe('TR-00013');
    expect(nextCode([], 'CH', 4)).toBe('CH-0001');
    expect(nextCodes(['TR-00001'], 'TR', 2)).toEqual(['TR-00002', 'TR-00003']);
  });
  it('lit un QR Artech ou un code brut', () => {
    expect(parseScannedCode(slabQrPayload('TR-00012'))).toBe('TR-00012');
    expect(parseScannedCode(' tr-00012 ')).toBe('TR-00012');
  });
  it('niveau d’alerte des consommables', () => {
    expect(consumableLevel({ quantity: 0, alert_threshold: 5 })).toBe('rupture');
    expect(consumableLevel({ quantity: 5, alert_threshold: 5 })).toBe('alerte');
    expect(consumableLevel({ quantity: 6, alert_threshold: 5 })).toBe('ok');
  });
});

describe('encodeur QR', () => {
  it('Reed-Solomon : exemple de référence « HELLO WORLD » 1-M', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, rsDivisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
  it('bits de format niveau M, masque 0 = 101010000010010', () => {
    expect(formatBits(0).toString(2).padStart(15, '0')).toBe('101010000010010');
  });
  it('capacités de la norme (niveau M)', () => {
    expect(dataCodewords(1)).toBe(16);
    expect(dataCodewords(2)).toBe(28);
    expect(dataCodewords(7)).toBe(124);
    expect(dataCodewords(10)).toBe(216);
  });
  it('produit une matrice avec les trois motifs de repérage', () => {
    const qr = encodeQr(slabQrPayload('TR-00012'));
    expect(qr.version).toBe(2);
    expect(qr.size).toBe(25);
    const finderAt = (x: number, y: number) =>
      [0, 1, 2, 3, 4, 5, 6].every((i) => qr.modules[y]![x + i] && qr.modules[y + 6]![x + i]) &&
      !qr.modules[y + 1]![x + 1];
    expect(finderAt(0, 0)).toBe(true);
    expect(finderAt(qr.size - 7, 0)).toBe(true);
    expect(finderAt(0, qr.size - 7)).toBe(true);
    expect(qr.modules[qr.size - 8]![8]).toBe(true); // module sombre obligatoire
  });
  it('refuse un texte trop long', () => {
    expect(() => encodeQr('x'.repeat(400))).toThrow();
  });
});
