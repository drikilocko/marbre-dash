import { computeProfitability, summarizeProfitability } from './profitability';
import { findBookingConflicts, ganttBar, isProjectLate, monthGrid, nextNumber } from './planning';

const base = {
  sale_amount: 2_000_000,
  estimated_cost: 1_200_000,
  material_cost: 800_000,
  labor_cost: 300_000,
  subcontract_cost: 100_000,
  transport_cost: 50_000,
};

describe('rentabilité par projet', () => {
  it('additionne matière, main-d’œuvre, sous-traitance et transport face au prix de vente', () => {
    const r = computeProfitability(base);
    expect(r.totalCost).toBe(1_250_000);
    expect(r.margin).toBe(750_000);
    expect(r.marginRate).toBeCloseTo(37.5);
    expect(r.status).toBe('rentable');
    expect(r.overrun).toBe(50_000);
  });

  it('impute les dépenses liées, le SAV, et classe sous-traitance / transport', () => {
    const r = computeProfitability(base, {
      expenses: [
        { category: 'sous_traitance', amount: 200_000 },
        { category: 'carburant', amount: 30_000 },
        { category: 'fournitures', amount: 20_000 },
      ],
      tickets: [{ cost: 150_000 }],
    });
    expect(r.subcontract).toBe(300_000);
    expect(r.transport).toBe(80_000);
    expect(r.other).toBe(20_000);
    expect(r.sav).toBe(150_000);
    expect(r.totalCost).toBe(800_000 + 300_000 + 300_000 + 80_000 + 150_000 + 20_000);
  });

  it('valorise les heures pointées seulement si la main-d’œuvre n’est pas saisie', () => {
    expect(computeProfitability({ ...base, labor_cost: 0 }, { laborMinutes: 600, hourlyRate: 2_500 }).labor).toBe(25_000);
    expect(computeProfitability(base, { laborMinutes: 600, hourlyRate: 2_500 }).labor).toBe(300_000);
    expect(computeProfitability(base, { laborMinutes: 90 }).laborHours).toBe(1.5);
  });

  it('signale les projets à perte, à marge faible et sans prix de vente', () => {
    expect(computeProfitability({ ...base, sale_amount: 1_000_000 }).status).toBe('perte');
    expect(computeProfitability({ ...base, sale_amount: 1_400_000 }).status).toBe('faible');
    const none = computeProfitability({ ...base, sale_amount: 0 });
    expect(none.status).toBe('sans_vente');
    expect(none.marginRate).toBeNull();
  });

  it('résume un portefeuille', () => {
    const s = summarizeProfitability([computeProfitability(base), computeProfitability({ ...base, sale_amount: 1_000_000 })]);
    expect(s.revenue).toBe(3_000_000);
    expect(s.margin).toBe(500_000);
    expect(s.losses).toBe(1);
  });
});

describe('planning', () => {
  it('détecte les projets en retard', () => {
    expect(isProjectLate({ planned_end: '2026-12-01', status: 'en_pose', actual_end: null }, '2026-12-29')).toBe(true);
    expect(isProjectLate({ planned_end: '2026-12-01', status: 'termine', actual_end: '2026-12-02' }, '2026-12-29')).toBe(false);
    expect(isProjectLate({ planned_end: '2027-01-10', status: 'en_pose', actual_end: null }, '2026-12-29')).toBe(false);
  });

  it('numérote selon le modèle des paramètres, par année', () => {
    expect(nextNumber('PRJ-{YYYY}-{###}', ['PRJ-2026-007', 'PRJ-2026-012', 'PRJ-2025-099'], '2026-12-29')).toBe('PRJ-2026-013');
    expect(nextNumber('SAV-{YYYY}-{###}', [], '2027-01-02')).toBe('SAV-2027-001');
  });

  it('place les barres du Gantt dans la fenêtre', () => {
    const bar = ganttBar('p', '2026-12-08', '2026-12-14', '2026-12-01', 28)!;
    expect(bar.left).toBeCloseTo(25);
    expect(bar.width).toBeCloseTo(25);
    expect(ganttBar('p', '2027-02-01', '2027-02-10', '2026-12-01', 28)).toBeNull();
    expect(ganttBar('p', '2026-11-20', '2026-12-03', '2026-12-01', 28)?.clippedStart).toBe(true);
  });

  it('construit une grille mensuelle du lundi au dimanche', () => {
    const grid = monthGrid('2026-12');
    expect(grid[0]).toBe('2026-11-30');
    expect(grid.length % 7).toBe(0);
    expect(grid).toContain('2026-12-31');
  });

  it('alerte sur un véhicule ou un poseur réservé deux fois le même jour', () => {
    const existing = [
      { id: 'a', scheduled_date: '2026-12-30', vehicle: 'Pick-up TG-7781-AC', team_lead_id: 'e1', team_member_ids: ['e2'], status: 'planifiee' as const },
      { id: 'b', scheduled_date: '2026-12-31', vehicle: 'Pick-up TG-7781-AC', team_lead_id: 'e3', team_member_ids: [], status: 'planifiee' as const },
    ];
    const c = findBookingConflicts({ scheduled_date: '2026-12-30', vehicle: 'Pick-up TG-7781-AC', team_lead_id: 'e4', team_member_ids: ['e2'] }, existing);
    expect(c.map((x) => x.reason).sort()).toEqual(['equipe', 'vehicule']);
    expect(findBookingConflicts({ id: 'a', scheduled_date: '2026-12-30', vehicle: 'Pick-up TG-7781-AC' }, existing)).toHaveLength(0);
  });
});
