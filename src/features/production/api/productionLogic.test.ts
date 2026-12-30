import type { EntityOf } from '@/domain';
import {
  buildOperations,
  deriveWorkOrderStatus,
  elapsedMinutes,
  maintenanceDue,
  nestPieces,
  nextWorkOrderNumber,
  runningMinutes,
  timerState,
  workOrderProgress,
} from './productionLogic';

const machine = (id: string, type: EntityOf<'machines'>['type'], status: EntityOf<'machines'>['status'] = 'en_service') =>
  ({ id, type, status }) as EntityOf<'machines'>;

describe('gamme et pointage', () => {
  it('construit les 7 opérations avec les machines par défaut', () => {
    const ops = buildOperations('wo1', [machine('ps', 'pont_scie'), machine('cnc', 'cnc'), machine('pol', 'polisseuse', 'en_panne')]);
    expect(ops.map((o) => o.type)).toEqual([
      'debitage',
      'decoupe',
      'faconnage',
      'polissage',
      'finition',
      'controle_qualite',
      'emballage',
    ]);
    expect(ops[0]!.machine_id).toBe('ps');
    expect(ops[1]!.machine_id).toBe('cnc');
    expect(ops[2]!.machine_id).toBeNull(); // pas de chanfreineuse
    expect(ops[3]!.machine_id).toBe('pol'); // seule polisseuse, même en panne
    expect(ops.map((o) => o.sequence)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('mesure le temps et l’état du chrono', () => {
    expect(elapsedMinutes('2026-12-29T08:00:00Z', '2026-12-29T09:25:00Z')).toBe(85);
    expect(elapsedMinutes('2026-12-29T08:00:00Z', '2026-12-29T08:00:10Z')).toBe(1);
    expect(timerState({ status: 'en_attente', actual_minutes: null })).toBe('a_faire');
    expect(timerState({ status: 'en_attente', actual_minutes: 30 })).toBe('en_pause');
    expect(
      runningMinutes({ status: 'en_cours', actual_minutes: 30, started_at: '2026-12-29T08:00:00Z' }, '2026-12-29T08:20:00Z'),
    ).toBe(50);
  });

  it('avancement et statut de l’OF', () => {
    const ops = [
      { status: 'termine' as const, sequence: 0, type: 'debitage' as const, actual_minutes: 40 },
      { status: 'en_cours' as const, sequence: 1, type: 'decoupe' as const, actual_minutes: null },
      { status: 'en_attente' as const, sequence: 2, type: 'polissage' as const, actual_minutes: null },
    ];
    const p = workOrderProgress(ops);
    expect(p.percent).toBe(33);
    expect(p.current?.type).toBe('decoupe');
    expect(deriveWorkOrderStatus('planifie', ops)).toBe('en_cours');
    expect(deriveWorkOrderStatus('en_cours', ops.map((o) => ({ ...o, status: o.status === 'en_cours' ? ('en_attente' as const) : o.status })))).toBe('en_pause');
    expect(deriveWorkOrderStatus('en_cours', ops.map((o) => ({ ...o, status: 'termine' as const })))).toBe('termine');
  });

  it('numérote les OF par année et signale les maintenances', () => {
    expect(nextWorkOrderNumber(['OF-2026-0041', 'OF-2025-0100'], '2026-12-29')).toBe('OF-2026-0042');
    expect(maintenanceDue({ next_maintenance_date: '2026-12-20' }, '2026-12-29')).toBe('en_retard');
    expect(maintenanceDue({ next_maintenance_date: '2027-01-03' }, '2026-12-29')).toBe('bientot');
    expect(maintenanceDue({ next_maintenance_date: '2027-03-01' }, '2026-12-29')).toBeNull();
  });
});

describe('calepinage et rendement matière', () => {
  const slab = (id: string, l = 3000, w = 1800) => ({ id, code: id, length_mm: l, width_mm: w });

  it('place un plan de travail et une crédence, calcule rendement et chutes', () => {
    const r = nestPieces(
      [
        { id: 'pt', label: 'Plan', length_mm: 2400, width_mm: 650, quantity: 1 },
        { id: 'cr', label: 'Crédence', length_mm: 2400, width_mm: 600, quantity: 1 },
      ],
      [slab('TR-1')],
      { kerf: 0 },
    );
    expect(r.unplaced).toHaveLength(0);
    expect(r.layouts).toHaveLength(1);
    // pièces : 1,56 + 1,44 = 3,00 m² sur 5,40 m²
    expect(r.piecesAreaM2).toBe(3);
    expect(r.slabsAreaM2).toBe(5.4);
    expect(r.yieldPercent).toBe(55.56);
    // chutes : 600 × 650 et 600 × 600 à droite, 3000 × 550 en bas
    const offcuts = r.layouts[0]!.offcuts.map((o) => [o.w, o.h]);
    expect(offcuts).toEqual([
      [600, 650],
      [600, 600],
      [3000, 550],
    ]);
    expect(r.offcutsAreaM2).toBe(2.4);
    expect(r.wastePercent).toBeCloseTo(0);
  });

  it('ne déborde jamais de la tranche et passe à la tranche suivante', () => {
    const r = nestPieces(
      [{ id: 'd', label: 'Dalle', length_mm: 1000, width_mm: 900, quantity: 13 }],
      [slab('A'), slab('B')],
      { kerf: 0 },
    );
    // 3 dalles par bande × 2 bandes = 6 par tranche
    expect(r.layouts.map((l) => l.placements.length)).toEqual([6, 6]);
    expect(r.unplaced).toHaveLength(1);
    expect(r.yieldPercent).toBe(100);
    for (const l of r.layouts)
      for (const p of l.placements) {
        expect(p.x + p.w).toBeLessThanOrEqual(l.slab.length_mm);
        expect(p.y + p.h).toBeLessThanOrEqual(l.slab.width_mm);
      }
  });

  it('tient compte du trait de scie', () => {
    const r = nestPieces(
      [{ id: 'd', label: 'Dalle', length_mm: 1000, width_mm: 900, quantity: 3 }],
      [slab('A')],
      { kerf: 4 },
    );
    // 3 × (1000 + 4) > 3000 + 4 : la 3e dalle ne rentre plus sur la bande
    expect(r.layouts[0]!.placements).toHaveLength(2);
    expect(r.unplaced).toHaveLength(1);
  });

  it('tourne une pièce si nécessaire, sauf veinage imposé', () => {
    const tall = [{ id: 'm', label: 'Marche', length_mm: 1700, width_mm: 2900, quantity: 1 }];
    expect(nestPieces(tall, [slab('A')], { kerf: 0 }).unplaced).toHaveLength(0);
    expect(
      nestPieces([{ ...tall[0]!, rotatable: false }], [slab('A')], { kerf: 0 }).unplaced,
    ).toHaveLength(1);
  });

  it('rendement nul sans tranche', () => {
    const r = nestPieces([{ id: 'x', label: 'X', length_mm: 500, width_mm: 500, quantity: 1 }], []);
    expect(r.yieldPercent).toBe(0);
    expect(r.unplaced).toHaveLength(1);
  });
});
