import { acquiredForYear, checkLeaveRequest, countLeaveDays, leaveBalance } from './leave';
import { DEFAULT_TOGO_HOLIDAYS } from './settings';

describe('Décompte des jours de congé', () => {
  it('exclut les dimanches et les jours fériés', () => {
    // Lundi 21/12/2026 → dimanche 27/12/2026 : 6 jours ouvrables − Noël (vendredi 25) = 5
    expect(
      countLeaveDays('2026-12-21', '2026-12-27', DEFAULT_TOGO_HOLIDAYS, { count_saturday: true }),
    ).toBe(5);
  });

  it('exclut aussi le samedi si le paramètre le demande', () => {
    expect(
      countLeaveDays('2026-12-21', '2026-12-27', DEFAULT_TOGO_HOLIDAYS, { count_saturday: false }),
    ).toBe(4);
  });

  it('gère les fêtes mobiles datées et les périodes inversées', () => {
    const holidays = [...DEFAULT_TOGO_HOLIDAYS, { date: '2026-04-06', label: 'Lundi de Pâques' }];
    expect(countLeaveDays('2026-04-06', '2026-04-07', holidays, { count_saturday: true })).toBe(1);
    expect(countLeaveDays('2026-04-07', '2026-04-06', holidays, { count_saturday: true })).toBe(0);
  });
});

describe('Soldes de congés', () => {
  it('disponible = acquis + report − pris, projeté = disponible − en attente', () => {
    const b = leaveBalance({ acquired: 30, carried_over: 4, taken: 12 }, 5);
    expect(b.available).toBe(22);
    expect(b.projected).toBe(17);
  });

  it('utilise le droit annuel par défaut sans ligne de solde', () => {
    expect(leaveBalance(null, 0, 30).available).toBe(30);
  });

  it('proratise les droits l’année de l’embauche', () => {
    expect(acquiredForYear('2020-03-10', 2026, 30)).toBe(30);
    expect(acquiredForYear('2026-07-01', 2026, 30)).toBe(15); // 6 mois
    expect(acquiredForYear('2027-01-01', 2026, 30)).toBe(0);
  });

  it('refuse une demande au-delà du solde ou qui chevauche une autre', () => {
    const req = { type: 'annuel', start_date: '2026-12-21', end_date: '2026-12-24', days: 4 };
    expect(checkLeaveRequest(req, 10, [])).toEqual([]);
    expect(checkLeaveRequest(req, 2, [])[0]).toMatch(/Solde insuffisant/);
    expect(
      checkLeaveRequest(req, 10, [
        { start_date: '2026-12-24', end_date: '2026-12-31', status: 'approuve' },
      ]),
    ).toContain('Une autre demande couvre déjà ces dates.');
    // Une maladie ne consomme pas le solde ; une demande refusée ne bloque pas
    expect(
      checkLeaveRequest({ ...req, type: 'maladie' }, 0, [
        { start_date: '2026-12-21', end_date: '2026-12-22', status: 'refuse' },
      ]),
    ).toEqual([]);
  });
});
