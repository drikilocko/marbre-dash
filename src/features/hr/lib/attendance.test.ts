import {
  evaluateCheckIn,
  evaluateCheckOut,
  holidayOf,
  isWorkingDay,
  monthDays,
  summarizeAttendance,
} from './attendance';
import { computeFinalSettlement, seniority } from './endOfContract';
import { expiryStatus } from './safety';
import {
  DEFAULT_TOGO_HOLIDAYS,
  DEFAULT_WORK_HOURS,
  parseHolidays,
  parseWorkHours,
} from './settings';

const WH = DEFAULT_WORK_HOURS; // 07:30 → 17:00, samedi 13:00, tolérance 10 min, seuil HS 30 min

describe('Pointage : retards', () => {
  it('tolère les minutes de grâce puis compte tout le retard', () => {
    expect(evaluateCheckIn('07:25', WH)).toEqual({ status: 'present', late_minutes: 0 });
    expect(evaluateCheckIn('07:40', WH)).toEqual({ status: 'present', late_minutes: 0 });
    expect(evaluateCheckIn('07:45', WH)).toEqual({ status: 'retard', late_minutes: 15 });
  });
});

describe('Pointage : heures supplémentaires', () => {
  it('compte le dépassement au-delà du seuil, en semaine', () => {
    // Mardi 29/12/2026
    expect(evaluateCheckOut('17:20', '2026-12-29', WH)).toBe(0);
    expect(evaluateCheckOut('18:30', '2026-12-29', WH)).toBe(90);
  });

  it('utilise la fin de journée du samedi', () => {
    // Samedi 26/12/2026 : fin 13:00
    expect(evaluateCheckOut('14:00', '2026-12-26', WH)).toBe(60);
  });

  it('cumule retards et heures sup par employé', () => {
    const s = summarizeAttendance([
      {
        employee_id: 'a',
        work_date: '2026-12-28',
        status: 'retard',
        late_minutes: 20,
        overtime_minutes: 0,
      },
      {
        employee_id: 'a',
        work_date: '2026-12-29',
        status: 'present',
        late_minutes: 0,
        overtime_minutes: 90,
      },
      {
        employee_id: 'a',
        work_date: '2026-12-30',
        status: 'absent',
        late_minutes: 0,
        overtime_minutes: 0,
      },
    ]).get('a')!;
    expect(s).toMatchObject({
      present: 2,
      late: 1,
      absent: 1,
      late_minutes: 20,
      overtime_minutes: 90,
    });
  });
});

describe('Calendrier et jours fériés (Togo par défaut, paramétrables)', () => {
  it('reconnaît les fêtes fixes et exclut dimanches et fériés', () => {
    expect(holidayOf('2026-04-27', DEFAULT_TOGO_HOLIDAYS)).toBe('Fête de l’Indépendance');
    expect(isWorkingDay('2026-12-25', WH, DEFAULT_TOGO_HOLIDAYS)).toBe(false);
    expect(isWorkingDay('2026-12-27', WH, DEFAULT_TOGO_HOLIDAYS)).toBe(false); // dimanche
    expect(isWorkingDay('2026-12-26', { ...WH, saturday: false }, DEFAULT_TOGO_HOLIDAYS)).toBe(
      false,
    );
    expect(isWorkingDay('2026-12-29', WH, DEFAULT_TOGO_HOLIDAYS)).toBe(true);
    expect(monthDays('2026-02')).toHaveLength(28);
  });

  it('retombe sur les défauts si le paramètre est absent', () => {
    expect(parseHolidays(undefined)).toEqual(DEFAULT_TOGO_HOLIDAYS);
    expect(parseWorkHours({ start: '08:00' }).start).toBe('08:00');
    expect(parseWorkHours({ start: '08:00' }).saturday_end).toBe('13:00');
  });
});

describe('Sécurité et fin de contrat', () => {
  it('classe les échéances', () => {
    expect(expiryStatus('2026-12-01', '2026-12-29')).toBe('expired');
    expect(expiryStatus('2027-01-10', '2026-12-29')).toBe('soon');
    expect(expiryStatus('2027-06-10', '2026-12-29')).toBe('ok');
    expect(expiryStatus(null, '2026-12-29')).toBe('none');
  });

  it('calcule un solde de tout compte indicatif', () => {
    const r = computeFinalSettlement({
      base_salary: 130000,
      working_days_per_month: 26,
      days_worked_last_month: 10,
      leave_days_remaining: 6,
      notice_indemnity: 20000,
      outstanding_advances: 15000,
    });
    // journalier 5 000 : 50 000 + 30 000 + 20 000 − 15 000
    expect(r.total).toBe(85000);
    expect(r.lines).toHaveLength(4);
    expect(seniority('2023-08-15', '2026-12-29')).toBe('3 ans et 4 mois');
  });
});
