import {
  ENTITY_NAMES,
  entities,
  PROJECT_TYPES,
  type EntityName,
  type EntityOf,
  type InputOf,
  type PaymentMethod,
  type ProjectType,
} from '@/domain';
import { DEFAULT_ROLES, permissionCatalog } from '@/auth/rbac';
import {
  COMPANY_NAMES,
  COMPANY_PREFIXES,
  CONSUMABLES,
  DEPARTMENTS,
  FEMALE_FIRST_NAMES,
  LAST_NAMES,
  LOME_DISTRICTS,
  MACHINES,
  MALE_FIRST_NAMES,
  MATERIALS,
  OTHER_CITIES,
  POSITIONS,
  STREETS,
  SUPPLIERS,
  TOGO_FIXED_HOLIDAYS,
} from './fixtures';
import type { SeedData } from './types';

/**
 * Générateur de données de démonstration — déterministe (même graine → mêmes données),
 * mais daté par rapport à `ref` (aujourd'hui par défaut) pour que les tableaux de bord
 * aient toujours des données « du mois » et « du jour ».
 *
 * Volumes : 25 employés, 80 clients, 40 matières, 300 tranches, 120 projets sur 18 mois,
 * ~160 devis, ~100 commandes, ~200 factures et leurs paiements.
 */

export const DEMO_EMAILS = {
  admin: 'admin@artech.tg',
  comptable: 'comptable@artech.tg',
  secretaire: 'secretaire@artech.tg',
} as const;

export interface SeedOptions {
  ref?: Date;
  seed?: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;

export function generateSeed(options: SeedOptions = {}): SeedData {
  const ref = options.ref ?? new Date();
  const rand = mulberry32(options.seed ?? 2026);
  const refMidnight = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());

  /* ------------------------------ utilitaires ------------------------------ */
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const chance = (p: number) => rand() < p;
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const round = (n: number, step = 1) => Math.round(n / step) * step;
  const uuid = () => {
    const h = () => Math.floor(rand() * 16).toString(16);
    const s = (n: number) => Array.from({ length: n }, h).join('');
    return `${s(8)}-${s(4)}-4${s(3)}-${'89ab'[Math.floor(rand() * 4)]}${s(3)}-${s(12)}`;
  };
  /** Date YYYY-MM-DD à `offset` jours de la date de référence (Lomé = UTC+0). */
  const day = (offset: number) => new Date(refMidnight + offset * DAY).toISOString().slice(0, 10);
  const at = (offset: number, hour = 8) =>
    new Date(refMidnight + offset * DAY + hour * 3_600_000).toISOString();
  const weekday = (offset: number) => new Date(refMidnight + offset * DAY).getUTCDay();
  const phone = () => {
    const prefix = pick(['90', '91', '92', '93', '70', '96', '97', '98', '99', '79']);
    const p2 = () => String(int(0, 99)).padStart(2, '0');
    return `+228 ${prefix} ${p2()} ${p2()} ${p2()}`;
  };
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z]/g, '')
      .toLowerCase();
  const area = (l: number, w: number) => Math.round((l * w) / 10_000) / 100; // mm → m², 2 déc.

  const out = Object.fromEntries(ENTITY_NAMES.map((n) => [n, []])) as unknown as SeedData;
  const refIso = at(0, 6);

  function put<K extends EntityName>(
    name: K,
    data: InputOf<K> & { id?: string },
    createdAt: string = refIso,
  ): EntityOf<K> {
    const row = entities[name].schema.parse({
      ...data,
      id: data.id ?? uuid(),
      created_at: createdAt,
      updated_at: createdAt,
      created_by: null,
      deleted_at: null,
    }) as EntityOf<K>;
    (out[name] as EntityOf<K>[]).push(row);
    return row;
  }

  /* --------------------------------- Système -------------------------------- */
  const roleByCode: Record<string, EntityOf<'roles'>> = {};
  for (const r of DEFAULT_ROLES) {
    roleByCode[r.code] = put('roles', {
      code: r.code,
      name: r.name,
      description: r.description,
      permissions: r.permissions,
      is_system: true,
    });
  }
  for (const p of permissionCatalog()) put('permissions', p);

  const settingsList: [string, unknown, string][] = [
    [
      'company',
      {
        name: 'Artech Marbrerie',
        slogan: "L'art de la pierre naturelle",
        address: 'Zone industrielle du Port Autonome, Lomé',
        city: 'Lomé',
        country: 'Togo',
        phone: '+228 22 27 45 10',
        email: 'contact@artech.tg',
        nif: 'À renseigner',
        rccm: 'À renseigner',
        logo_url: null,
      },
      'Identité de la société (en-têtes PDF)',
    ],
    [
      'locale',
      {
        language: 'fr',
        timezone: 'Africa/Lome',
        currency: 'XOF',
        currency_label: 'FCFA',
        decimals: 0,
      },
      'Langue, fuseau et devise',
    ],
    ['tax', { vat_rate: 18, vat_label: 'TVA 18 %' }, 'TVA (Togo, paramétrable)'],
    [
      'numbering',
      {
        quote: 'DEV-{YYYY}-{####}',
        order: 'CMD-{YYYY}-{####}',
        invoice: 'FAC-{YYYY}-{####}',
        credit_note: 'AV-{YYYY}-{####}',
        purchase_order: 'BC-{YYYY}-{####}',
        work_order: 'OF-{YYYY}-{####}',
        project: 'PRJ-{YYYY}-{###}',
        ticket: 'SAV-{YYYY}-{###}',
      },
      'Formats de numérotation',
    ],
    [
      'payroll',
      {
        warning: 'Taux de démonstration — à valider par le comptable avant toute paie réelle.',
        cnss_employee_rate: 4,
        cnss_employer_rate: 17.5,
        cnss_ceiling: null,
        overtime_rate: 1.25,
        working_days_per_month: 26,
        irpp_brackets: [
          { up_to: 75000, rate: 0 },
          { up_to: 250000, rate: 3 },
          { up_to: 500000, rate: 10 },
          { up_to: null, rate: 20 },
        ],
      },
      'Règles de paie (Togo par défaut, paramétrables)',
    ],
    [
      'hr.public_holidays',
      TOGO_FIXED_HOLIDAYS,
      'Jours fériés fixes (Togo) — ajouter les fêtes mobiles chaque année',
    ],
    [
      'hr.work_hours',
      { start: '07:30', end: '17:00', late_tolerance_minutes: 10, saturday: true },
      'Horaires',
    ],
    ['session', { idle_lock_minutes: 15 }, 'Verrouillage après inactivité'],
    ['sales.reminders', { levels: [7, 15, 30, 60] }, 'Relances graduées (jours après échéance)'],
  ];
  for (const [key, value, description] of settingsList)
    put('settings', { key, value, description });

  /* ------------------------------------ RH ----------------------------------- */
  const deptByCode: Record<string, EntityOf<'departments'>> = {};
  for (const [code, name] of DEPARTMENTS) deptByCode[code] = put('departments', { code, name });

  const employees: EntityOf<'employees'>[] = [];
  const employeesByTitle: Record<string, EntityOf<'employees'>[]> = {};
  const salaryByEmployee = new Map<string, number>();
  let matricule = 1;
  const usedNames = new Set<string>();
  for (const [title, deptCode, category, salary, headcount] of POSITIONS) {
    const position = put('positions', {
      title,
      department_id: deptByCode[deptCode]!.id,
      category: category as EntityOf<'positions'>['category'],
    });
    for (let i = 0; i < headcount; i++) {
      const female =
        title === 'Secrétaire de direction' ||
        title === 'Comptable' ||
        (category !== 'production' && category !== 'pose' && chance(0.3));
      let first = '';
      let last = '';
      do {
        first = pick(female ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES);
        last = pick(LAST_NAMES);
      } while (usedNames.has(`${first} ${last}`));
      usedNames.add(`${first} ${last}`);
      const hireOffset = -int(120, 3200);
      const contractType: EntityOf<'employees'>['contract_type'] =
        category === 'direction' || category === 'administratif'
          ? 'cdi'
          : pick(['cdi', 'cdi', 'cdi', 'cdd', 'journalier'] as const);
      const mat = `ART-${String(matricule++).padStart(3, '0')}`;
      const emp = put(
        'employees',
        {
          matricule: mat,
          first_name: first,
          last_name: last,
          gender: female ? 'F' : 'M',
          birth_date: day(-int(22, 55) * 365 - int(0, 364)),
          phone: phone(),
          email:
            category === 'administratif' || category === 'direction' || category === 'commercial'
              ? `${slug(first)}.${slug(last)}@artech.tg`
              : null,
          address: `${pick(LOME_DISTRICTS)}, Lomé`,
          position_id: position.id,
          department_id: deptByCode[deptCode]!.id,
          hire_date: day(hireOffset),
          contract_type: contractType,
          status: 'actif',
          cnss_number: `CNSS-${int(100000, 999999)}`,
          id_card_number: `TG-${int(1000000, 9999999)}`,
          emergency_contact: `${pick(FEMALE_FIRST_NAMES)} ${last} · ${phone()}`,
          qr_code: `EMP:${mat}`,
          skills:
            category === 'production'
              ? {
                  pont_scie: int(0, 4),
                  cnc: int(0, 4),
                  polisseuse: int(1, 4),
                  chanfreineuse: int(0, 3),
                  waterjet: int(0, 3),
                }
              : {},
        },
        at(hireOffset),
      );
      employees.push(emp);
      (employeesByTitle[title] ??= []).push(emp);
      const base = round(salary * (0.92 + rand() * 0.16), 500);
      salaryByEmployee.set(emp.id, base);
      put('contracts', {
        employee_id: emp.id,
        type: contractType,
        start_date: emp.hire_date,
        end_date: contractType === 'cdd' ? day(int(20, 300)) : null,
        base_salary: base,
        daily_rate: contractType === 'journalier' ? round(base / 26, 100) : null,
        weekly_hours: 40,
        bank_name: pick(['Orabank Togo', 'Ecobank Togo', 'UTB', 'BTCI', 'Société Générale Togo']),
        rib: `TG${int(10, 99)} ${int(10000, 99999)} ${int(10000000, 99999999)} ${int(10, 99)}`,
        status: 'actif',
      });
    }
  }
  const director = employeesByTitle['Directeur général']![0]!;
  const workshopChief = employeesByTitle["Chef d'atelier"]![0]!;
  const poseChief = employeesByTitle['Chef d’équipe pose']![0]!;
  const salesReps = employeesByTitle['Commercial']!;
  const posers = [poseChief, ...employeesByTitle['Poseur']!];
  const operators = [
    ...employeesByTitle['Marbrier']!,
    ...employeesByTitle['Polisseur']!,
    ...employeesByTitle['Opérateur CNC']!,
  ];
  // Hiérarchie
  for (const e of employees) {
    if (e.id === director.id) continue;
    const pos = out.positions.find((p) => p.id === e.position_id)!;
    const manager =
      pos.category === 'production' && e.id !== workshopChief.id
        ? workshopChief
        : pos.category === 'pose' && e.id !== poseChief.id
          ? poseChief
          : director;
    e.manager_id = manager.id;
  }
  deptByCode.DIR!.manager_id = director.id;
  deptByCode.PROD!.manager_id = workshopChief.id;
  deptByCode.POSE!.manager_id = poseChief.id;
  const daf = employeesByTitle['Responsable administratif et financier']![0]!;
  deptByCode.ADM!.manager_id = daf.id;
  deptByCode.COM!.manager_id = salesReps[0]!.id;
  deptByCode.LOG!.manager_id = employeesByTitle['Magasinier']![0]!.id;

  // Utilisateurs de démonstration
  const adminUser = put('users', {
    email: DEMO_EMAILS.admin,
    full_name: `${director.first_name} ${director.last_name}`,
    role_id: roleByCode.admin!.id,
    employee_id: director.id,
    phone: director.phone,
    is_active: true,
  });
  const accountant = employeesByTitle['Comptable']![0]!;
  put('users', {
    email: DEMO_EMAILS.comptable,
    full_name: `${accountant.first_name} ${accountant.last_name}`,
    role_id: roleByCode.comptable!.id,
    employee_id: accountant.id,
    phone: accountant.phone,
    is_active: true,
  });
  const secretary = employeesByTitle['Secrétaire de direction']![0]!;
  const secretaryUser = put('users', {
    email: DEMO_EMAILS.secretaire,
    full_name: `${secretary.first_name} ${secretary.last_name}`,
    role_id: roleByCode.secretaire!.id,
    employee_id: secretary.id,
    phone: secretary.phone,
    is_active: true,
  });

  // Présences : 60 derniers jours (lundi → samedi), jour courant inclus
  const holidaySet = new Set(TOGO_FIXED_HOLIDAYS.map((h) => h.date));
  for (let off = -60; off <= 0; off++) {
    const wd = weekday(off);
    if (wd === 0) continue;
    const date = day(off);
    const isHoliday = holidaySet.has(date.slice(5));
    for (const e of employees) {
      if (isHoliday) {
        put(
          'attendances',
          { employee_id: e.id, work_date: date, status: 'ferie', source: 'manuel' },
          at(off, 7),
        );
        continue;
      }
      const r = rand();
      const status = r < 0.03 ? 'absent' : r < 0.1 ? 'retard' : 'present';
      const late = status === 'retard' ? int(12, 70) : 0;
      const inMin = 7 * 60 + 30 + (status === 'retard' ? late : -int(0, 20));
      const isToday = off === 0;
      const outMin = (wd === 6 ? 13 * 60 : 17 * 60) + (chance(0.15) ? int(30, 150) : int(0, 15));
      const hhmm = (m: number) =>
        `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      put(
        'attendances',
        {
          employee_id: e.id,
          work_date: date,
          status,
          check_in: status === 'absent' ? null : hhmm(inMin),
          check_out: status === 'absent' || isToday ? null : hhmm(outMin),
          late_minutes: late,
          overtime_minutes:
            !isToday && outMin > (wd === 6 ? 13 * 60 + 30 : 17 * 60 + 30)
              ? outMin - (wd === 6 ? 13 * 60 : 17 * 60)
              : 0,
          source: chance(0.7) ? 'qr' : 'manuel',
        },
        at(off, 7),
      );
    }
  }

  // Congés & soldes
  const year = ref.getUTCFullYear();
  for (const e of employees) {
    const taken = int(0, 14);
    put('leave_balances', {
      employee_id: e.id,
      year,
      acquired: 30,
      taken,
      carried_over: int(0, 6),
    });
  }
  for (let i = 0; i < 18; i++) {
    const e = pick(employees);
    const startOff = int(-200, 45);
    const days = int(1, 12);
    const status =
      startOff > 0
        ? chance(0.6)
          ? 'en_attente'
          : 'approuve'
        : pick(['approuve', 'approuve', 'refuse'] as const);
    put('leaves', {
      employee_id: e.id,
      type: pick([
        'annuel',
        'annuel',
        'annuel',
        'maladie',
        'evenement_familial',
        'sans_solde',
      ] as const),
      start_date: day(startOff),
      end_date: day(startOff + days - 1),
      days,
      status,
      reason: pick([
        'Congé annuel',
        'Raisons familiales',
        'Mariage',
        'Repos médical',
        'Voyage au village',
      ]),
      approved_by: status === 'en_attente' ? null : adminUser.id,
      approved_at: status === 'en_attente' ? null : at(startOff - 5, 10),
    });
  }

  // Sécurité au travail
  for (const e of employees) {
    const pos = out.positions.find((p) => p.id === e.position_id)!;
    if (pos.category === 'production' || pos.category === 'pose') {
      for (const item of ['gants', 'lunettes', 'masque_anti_silice', 'chaussures'] as const) {
        const off = -int(10, 300);
        put('ppe_issues', {
          employee_id: e.id,
          item,
          quantity: item === 'gants' || item === 'masque_anti_silice' ? int(2, 10) : 1,
          issued_at: day(off),
          expiry_date: day(off + (item === 'chaussures' ? 365 : item === 'lunettes' ? 180 : 60)),
        });
      }
    }
    const visitOff = -int(20, 360);
    put('medical_visits', {
      employee_id: e.id,
      type: 'periodique',
      visit_date: day(visitOff),
      next_visit_date: day(visitOff + 365),
      result: chance(0.92) ? 'apte' : 'apte_avec_reserves',
    });
    put('evaluations', {
      employee_id: e.id,
      year: year - 1,
      evaluator_id: e.manager_id ?? null,
      score: int(55, 96),
      strengths: pick([
        'Rigueur',
        'Polyvalence machines',
        'Relation client',
        'Ponctualité',
        'Qualité de finition',
      ]),
      improvements: pick(['Respect des délais', 'Port des EPI', 'Rangement atelier', 'Reporting']),
      objectives: pick([
        'Habilitation CNC',
        'Former un apprenti',
        'Réduire la casse de 20 %',
        'Développer le portefeuille architectes',
      ]),
    });
  }
  for (const e of [
    ...employeesByTitle['Opérateur CNC']!,
    ...employeesByTitle['Chauffeur']!,
    workshopChief,
  ]) {
    const off = -int(60, 700);
    put('trainings', {
      employee_id: e.id,
      title:
        e.id === workshopChief.id
          ? 'Sauveteur secouriste du travail'
          : employeesByTitle['Chauffeur']!.includes(e)
            ? 'Habilitation cariste'
            : 'Habilitation CNC 5 axes',
      type: 'habilitation',
      provider: pick(['Breton Academy', 'CFPT Lomé', 'Croix-Rouge togolaise']),
      obtained_at: day(off),
      expires_at: day(off + 730),
    });
  }
  put('incidents', {
    employee_id: pick(operators).id,
    type: 'accident_travail',
    occurred_at: at(-74, 10),
    location: 'Atelier — poste de débitage',
    description: 'Coupure légère à la main lors de la manutention d’une tranche.',
    severity: 'leger',
    lost_days: 2,
    actions: 'Rappel du port des gants anti-coupure, ventouses de manutention.',
  });
  put('incidents', {
    employee_id: null,
    type: 'presque_accident',
    occurred_at: at(-23, 15),
    location: 'Parc à tranches',
    description: 'Chevalet instable, tranche ayant glissé sans blesser personne.',
    severity: 'moyen',
    lost_days: 0,
    actions: 'Chevalet remplacé, contrôle mensuel des chevalets.',
  });

  // Paie : 3 derniers mois clôturés
  const payroll = settingsList.find((s) => s[0] === 'payroll')![1] as {
    cnss_employee_rate: number;
    cnss_employer_rate: number;
    irpp_brackets: { up_to: number | null; rate: number }[];
  };
  const irpp = (taxable: number) => {
    let tax = 0;
    let prev = 0;
    for (const b of payroll.irpp_brackets) {
      const top = b.up_to ?? Infinity;
      if (taxable > prev) tax += ((Math.min(taxable, top) - prev) * b.rate) / 100;
      prev = top;
    }
    return Math.round(tax);
  };
  const monthlyPayroll: { period: string; net: number; gross: number; employer: number }[] = [];
  for (let m = 18; m >= 1; m--) {
    const d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - m, 1));
    const period = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    let totalGross = 0;
    let totalNet = 0;
    let totalEmployer = 0;
    const detailed = m <= 3;
    const run = detailed
      ? put('payroll_runs', {
          period,
          status: 'paye',
          run_date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
            .toISOString()
            .slice(0, 10),
          validated_by: adminUser.id,
        })
      : null;
    for (const e of employees) {
      const base = salaryByEmployee.get(e.id)!;
      const overtimeHours = chance(0.35) ? int(2, 20) : 0;
      const overtime = Math.round((base / 173.33) * 1.25 * overtimeHours);
      const bonus = chance(0.25) ? round(int(10000, 40000), 500) : 0;
      const gross = base + overtime + bonus;
      const cnss = Math.round((gross * payroll.cnss_employee_rate) / 100);
      const tax = irpp(gross - cnss);
      const employer = Math.round((gross * payroll.cnss_employer_rate) / 100);
      const net = gross - cnss - tax;
      totalGross += gross;
      totalNet += net;
      totalEmployer += employer;
      if (run) {
        const slip = put('payslips', {
          payroll_run_id: run.id,
          employee_id: e.id,
          base_salary: base,
          gross,
          employee_deductions: cnss + tax,
          employer_charges: employer,
          net,
          worked_days: 26,
          overtime_hours: overtimeHours,
          status: 'paye',
          paid_at: run.run_date,
        });
        const items: InputOf<'payslip_items'>[] = [
          {
            payslip_id: slip.id,
            code: 'SB',
            label: 'Salaire de base',
            kind: 'gain',
            base,
            rate: null,
            amount: base,
          },
        ];
        if (overtime)
          items.push({
            payslip_id: slip.id,
            code: 'HS',
            label: `Heures supplémentaires (${overtimeHours} h)`,
            kind: 'gain',
            amount: overtime,
          });
        if (bonus)
          items.push({
            payslip_id: slip.id,
            code: 'PR',
            label: 'Prime de rendement',
            kind: 'gain',
            amount: bonus,
          });
        items.push({
          payslip_id: slip.id,
          code: 'CNSS',
          label: 'Cotisation CNSS salariale',
          kind: 'cotisation_salariale',
          base: gross,
          rate: payroll.cnss_employee_rate,
          amount: cnss,
        });
        if (tax)
          items.push({
            payslip_id: slip.id,
            code: 'IRPP',
            label: 'IRPP (barème paramétrable)',
            kind: 'retenue',
            base: gross - cnss,
            amount: tax,
          });
        items.push({
          payslip_id: slip.id,
          code: 'CNSS-P',
          label: 'Cotisation CNSS patronale',
          kind: 'cotisation_patronale',
          base: gross,
          rate: payroll.cnss_employer_rate,
          amount: employer,
        });
        for (const it of items) put('payslip_items', it);
      }
    }
    if (run) {
      run.total_gross = totalGross;
      run.total_net = totalNet;
      run.total_employer_charges = totalEmployer;
    }
    monthlyPayroll.push({ period, net: totalNet, gross: totalGross, employer: totalEmployer });
  }
  for (let i = 0; i < 4; i++) {
    const amount = round(int(30000, 200000), 5000);
    const installments = int(1, 6);
    put('advances_loans', {
      employee_id: pick(employees).id,
      type: amount > 100000 ? 'pret' : 'avance',
      amount,
      granted_at: day(-int(5, 90)),
      installments,
      monthly_deduction: Math.round(amount / installments),
      remaining: Math.round((amount / installments) * int(0, installments)),
      status: 'en_cours',
      reason: pick(['Frais de scolarité', 'Frais médicaux', 'Loyer', 'Cérémonie familiale']),
    });
  }

  /* ---------------------------------- Stock ---------------------------------- */
  const locations: EntityOf<'warehouses_locations'>[] = [];
  for (let i = 1; i <= 10; i++)
    locations.push(
      put('warehouses_locations', {
        code: `CH-${String.fromCharCode(64 + Math.ceil(i / 2))}${((i - 1) % 2) + 1}`,
        name: `Chevalet ${i}`,
        type: 'chevalet',
        capacity: 30,
      }),
    );
  for (let i = 1; i <= 4; i++)
    locations.push(
      put('warehouses_locations', {
        code: `RK-${i}`,
        name: `Rack chutes ${i}`,
        type: 'rack',
        capacity: 60,
      }),
    );
  const zoneBlocks = put('warehouses_locations', {
    code: 'ZB-1',
    name: 'Parc à blocs',
    type: 'zone',
    capacity: 40,
  });
  const magasin = put('warehouses_locations', {
    code: 'MAG',
    name: 'Magasin consommables',
    type: 'depot',
    capacity: null,
  });
  const chevalets = locations.filter((l) => l.type === 'chevalet');
  const racks = locations.filter((l) => l.type === 'rack');

  const suppliers = SUPPLIERS.map((s, i) =>
    put('suppliers', {
      code: `FRN-${String(i + 1).padStart(3, '0')}`,
      name: s.name,
      country: s.country,
      city: s.city,
      phone:
        s.country === 'Togo' ? phone() : `+${int(30, 99)} ${int(100, 999)} ${int(100000, 999999)}`,
      email: `contact@${slug(s.name).slice(0, 14)}.com`,
      contact_name: `${pick([...MALE_FIRST_NAMES, ...FEMALE_FIRST_NAMES])} ${pick(LAST_NAMES)}`,
      lead_time_days: s.lead,
      rating: int(3, 5),
      categories: s.categories,
      payment_terms_days: s.country === 'Togo' ? 30 : 60,
    }),
  );
  const supplierFor = (family: string) =>
    suppliers.find((s) => s.categories.includes(family)) ?? suppliers[0]!;

  const materials = MATERIALS.map((m, i) => {
    const sale = round(m.buy * (1.65 + rand() * 0.35), 500);
    return put('materials', {
      code: `MAT-${String(i + 1).padStart(3, '0')}`,
      name: m.name,
      family: m.family,
      origin: m.origin,
      finishes: m.finishes,
      thicknesses_mm: m.family === 'ceramique' ? [12, 20] : m.family === 'onyx' ? [20] : [20, 30],
      purchase_price_m2: m.buy,
      sale_price_m2: sale,
      cmup_m2: round(m.buy * (0.97 + rand() * 0.08), 100),
      color: m.color,
      min_stock_m2: m.family === 'onyx' ? 5 : int(10, 40),
      is_active: true,
    });
  });

  const blocks: EntityOf<'blocks'>[] = [];
  for (let i = 0; i < 15; i++) {
    const mat = pick(
      materials.filter(
        (m) => m.family === 'marbre' || m.family === 'granit' || m.family === 'pierre_locale',
      ),
    );
    const off = -int(30, 500);
    blocks.push(
      put('blocks', {
        code: `BLC-${String(i + 1).padStart(3, '0')}`,
        material_id: mat.id,
        supplier_id: supplierFor(mat.family).id,
        lot: `L${int(1000, 9999)}`,
        length_mm: int(2600, 3200),
        width_mm: int(1500, 1900),
        height_mm: int(1200, 1800),
        weight_kg: int(12000, 26000),
        status: i < 6 ? 'en_stock' : i < 8 ? 'en_debitage' : 'debite',
        received_at: day(off),
        cost: round(mat.purchase_price_m2 * int(55, 90), 1000),
        location_id: zoneBlocks.id,
      }),
    );
  }

  /* --------------------------------- Clients --------------------------------- */
  const clients: EntityOf<'clients'>[] = [];
  for (let i = 0; i < 80; i++) {
    const r = rand();
    const type: EntityOf<'clients'>['type'] =
      r < 0.55
        ? 'particulier'
        : r < 0.72
          ? 'professionnel'
          : r < 0.85
            ? 'architecte'
            : r < 0.94
              ? 'promoteur'
              : 'revendeur';
    const female = chance(0.4);
    const person = `${pick(female ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    const company =
      type === 'particulier'
        ? null
        : type === 'architecte'
          ? `Cabinet ${pick(LAST_NAMES)} Architecture`
          : `${pick(COMPANY_PREFIXES)} ${pick(COMPANY_NAMES)}`;
    const inLome = chance(0.85);
    const createdOff = -int(30, 600);
    const c = put(
      'clients',
      {
        code: `CLI-${String(i + 1).padStart(4, '0')}`,
        type,
        name: company ?? `${female ? 'Mme' : 'M.'} ${person}`,
        company,
        phone: phone(),
        phone2: chance(0.3) ? phone() : null,
        email: chance(0.6)
          ? `${slug(person.split(' ')[0]!)}.${slug(person.split(' ')[1] ?? 'client')}${i}@gmail.com`
          : null,
        city: inLome ? 'Lomé' : pick(OTHER_CITIES),
        district: inLome ? pick(LOME_DISTRICTS) : null,
        address: `${pick(STREETS)}`,
        nif: type === 'particulier' ? null : `${int(1000000000, 9999999999)}`,
        rccm: type === 'particulier' ? null : `TG-LFW-${int(2005, 2024)}-B-${int(1000, 9999)}`,
        payment_terms_days: type === 'particulier' ? 0 : pick([15, 30, 45]),
        credit_limit: type === 'particulier' ? 0 : round(int(2, 25) * 1_000_000, 500_000),
        source: pick([
          'bouche_a_oreille',
          'facebook',
          'whatsapp',
          'site_web',
          'salon',
          'architecte',
          'passage',
        ] as const),
        tags: [
          type === 'architecte'
            ? 'prescripteur'
            : pick(['VIP', 'fidèle', 'chantier en cours', 'nouveau', 'export']),
        ],
        score: int(20, 98),
        status: chance(0.92) ? 'actif' : 'inactif',
        sales_rep_id: pick(salesReps).id,
      },
      at(createdOff, 9),
    );
    clients.push(c);
    put('client_addresses', {
      client_id: c.id,
      label: type === 'particulier' ? 'Domicile' : 'Siège',
      address: c.address ?? pick(STREETS),
      city: c.city,
      district: c.district,
      is_default: true,
    });
    if (chance(0.35))
      put('client_addresses', {
        client_id: c.id,
        label: 'Chantier',
        address: `Lot ${int(1, 400)}, ${pick(STREETS)}`,
        city: 'Lomé',
        district: pick(LOME_DISTRICTS),
        gps: `6.${int(110000, 230000)}, 1.${int(150000, 300000)}`,
      });
    if (type !== 'particulier') {
      put('contacts', {
        client_id: c.id,
        name: person,
        role:
          type === 'architecte'
            ? 'Architecte'
            : pick(['Gérant', 'Directeur technique', 'Conducteur de travaux', 'Acheteur']),
        phone: c.phone,
        email: c.email,
        is_primary: true,
      });
      if (chance(0.5))
        put('contacts', {
          client_id: c.id,
          name: `${pick([...MALE_FIRST_NAMES, ...FEMALE_FIRST_NAMES])} ${pick(LAST_NAMES)}`,
          role: 'Assistant(e)',
          phone: phone(),
        });
    }
  }

  /* -------------------- Trésorerie (comptes avant paiements) -------------------- */
  const caisse = put('cash_accounts', {
    name: 'Caisse principale',
    type: 'caisse',
    opening_balance: 1_500_000,
    balance: 0,
  });
  const orabank = put('cash_accounts', {
    name: 'Orabank Togo — compte courant',
    type: 'banque',
    bank_name: 'Orabank Togo',
    account_number: 'TG055 01001 0123456789 12',
    opening_balance: 18_000_000,
    balance: 0,
  });
  const ecobank = put('cash_accounts', {
    name: 'Ecobank Togo — compte courant',
    type: 'banque',
    bank_name: 'Ecobank Togo',
    account_number: 'TG123 02002 9876543210 45',
    opening_balance: 9_500_000,
    balance: 0,
  });
  const momo = put('cash_accounts', {
    name: 'Mobile Money (T-Money / Flooz)',
    type: 'mobile_money',
    opening_balance: 250_000,
    balance: 0,
  });
  const accountFor = (method: PaymentMethod) =>
    method === 'especes'
      ? caisse
      : method === 'mobile_money'
        ? momo
        : chance(0.6)
          ? orabank
          : ecobank;

  /* ------------------------- Projets, devis, ventes ------------------------- */
  const sizeByType: Record<ProjectType, [number, number]> = {
    plan_travail: [2, 7],
    escalier: [8, 26],
    dallage: [30, 220],
    facade: [40, 260],
    vasque: [1, 3],
    salle_de_bain: [6, 22],
    cheminee: [2, 5],
    funeraire: [3, 9],
    autre: [3, 15],
  };
  const typeLabel: Record<ProjectType, string> = {
    plan_travail: 'Plan de travail cuisine',
    escalier: 'Escalier',
    dallage: 'Dallage',
    facade: 'Habillage de façade',
    vasque: 'Vasque et plan vasque',
    salle_de_bain: 'Salle de bain',
    cheminee: 'Habillage de cheminée',
    funeraire: 'Monument funéraire',
    autre: 'Ouvrage sur mesure',
  };
  const weightedTypes: ProjectType[] = [
    ...Array<ProjectType>(5).fill('plan_travail'),
    ...Array<ProjectType>(3).fill('escalier'),
    ...Array<ProjectType>(3).fill('dallage'),
    ...Array<ProjectType>(2).fill('salle_de_bain'),
    'facade',
    'vasque',
    'cheminee',
    'funeraire',
    ...PROJECT_TYPES.filter((t) => t === 'autre'),
  ];

  interface Built {
    quote: EntityOf<'quotes'>;
    subtotal: number;
    cost: number;
  }
  function buildQuote(
    clientId: string,
    type: ProjectType,
    issueOff: number,
    status: EntityOf<'quotes'>['status'],
    leadId: string | null,
    siteAddress: string,
  ): Built {
    const mat = pick(materials);
    const [min, max] = sizeByType[type];
    const surface = Math.round((min + rand() * (max - min)) * 100) / 100;
    const waste = type === 'dallage' || type === 'facade' ? 8 : 12;
    const qty = Math.round(surface * (1 + waste / 100) * 100) / 100;
    const thickness = pick(mat.thicknesses_mm);
    const finish = pick(mat.finishes);
    const quote = put(
      'quotes',
      {
        number: 'TMP',
        client_id: clientId,
        lead_id: leadId,
        status,
        issue_date: day(issueOff),
        valid_until: day(issueOff + 30),
        site_address: siteAddress,
        subtotal: 0,
        tax_amount: 0,
        total: 0,
        tax_rate: 18,
        waste_rate: waste,
        sales_rep_id: pick(salesReps).id,
      },
      at(issueOff, 10),
    );
    const lines: Omit<InputOf<'quote_lines'>, 'quote_id' | 'position'>[] = [];
    lines.push({
      kind: 'matiere',
      material_id: mat.id,
      description: `${mat.name} ${thickness / 10} cm, finition ${finish} (chute ${waste} % incluse)`,
      finish,
      thickness_mm: thickness,
      quantity: qty,
      unit: 'm2',
      unit_price: mat.sale_price_m2,
      unit_cost: mat.purchase_price_m2,
      total: Math.round(qty * mat.sale_price_m2),
    });
    if (type !== 'dallage' && type !== 'facade') {
      const ml = Math.round(Math.sqrt(surface) * 3.2 * 100) / 100;
      const edge = pick(['droit', 'demi-bosse', 'quart-de-rond', 'biseau']);
      const price = edge === 'droit' ? 6500 : 9500;
      lines.push({
        kind: 'chant',
        description: `Façonnage chant ${edge}`,
        quantity: ml,
        unit: 'ml',
        unit_price: price,
        unit_cost: Math.round(price * 0.4),
        total: Math.round(ml * price),
      });
    }
    if (type === 'plan_travail' || type === 'vasque' || type === 'salle_de_bain') {
      const cuts = int(1, 3);
      lines.push({
        kind: 'decoupe',
        description: 'Découpes évier / plaque de cuisson / robinet',
        quantity: cuts,
        unit: 'u',
        unit_price: 15000,
        unit_cost: 5000,
        total: cuts * 15000,
      });
    }
    if (type === 'plan_travail' && chance(0.6)) {
      const cred = Math.round((0.6 + rand() * 1.8) * 100) / 100;
      lines.push({
        kind: 'credence',
        material_id: mat.id,
        description: `Crédence ${mat.name}`,
        quantity: cred,
        unit: 'm2',
        unit_price: mat.sale_price_m2,
        unit_cost: mat.purchase_price_m2,
        total: Math.round(cred * mat.sale_price_m2),
      });
    }
    const posePrice = type === 'dallage' ? 6000 : type === 'facade' ? 12000 : 9000;
    lines.push({
      kind: 'pose',
      description: 'Pose sur chantier',
      quantity: surface,
      unit: 'm2',
      unit_price: posePrice,
      unit_cost: Math.round(posePrice * 0.5),
      total: Math.round(surface * posePrice),
    });
    const transport = siteAddress.includes('Lomé')
      ? round(int(25000, 75000), 5000)
      : round(int(100000, 180000), 5000);
    lines.push({
      kind: 'transport',
      description: 'Transport et manutention',
      quantity: 1,
      unit: 'forfait',
      unit_price: transport,
      unit_cost: Math.round(transport * 0.7),
      total: transport,
    });

    let subtotal = 0;
    let cost = 0;
    lines.forEach((l, idx) => {
      put('quote_lines', { ...l, quote_id: quote.id, position: idx }, at(issueOff, 10));
      subtotal += l.total;
      cost += Math.round(Number(l.quantity) * (l.unit_cost ?? 0));
    });
    const discount = chance(0.3) ? round(subtotal * pick([0.03, 0.05, 0.08]), 500) : 0;
    const net = subtotal - discount;
    const tax = Math.round(net * 0.18);
    quote.subtotal = subtotal;
    quote.discount = discount;
    quote.tax_amount = tax;
    quote.total = net + tax;
    quote.cost_total = cost;
    return { quote, subtotal: net, cost };
  }

  // Prospects (pipeline)
  const leadStages: EntityOf<'leads'>['stage'][] = [
    'nouveau',
    'mesures',
    'devis_envoye',
    'negociation',
    'gagne',
    'perdu',
  ];
  for (let i = 0; i < 45; i++) {
    const stage = pick(leadStages);
    const known = chance(0.4) ? pick(clients) : null;
    const name =
      known?.name ??
      `${chance(0.5) ? 'M.' : 'Mme'} ${pick([...MALE_FIRST_NAMES, ...FEMALE_FIRST_NAMES])} ${pick(LAST_NAMES)}`;
    const type = pick(weightedTypes);
    const off = -int(1, 120);
    const lead = put(
      'leads',
      {
        client_id: known?.id ?? null,
        name,
        phone: known?.phone ?? phone(),
        project_type: type,
        stage,
        estimated_amount: round(int(400_000, 12_000_000), 50_000),
        probability: {
          nouveau: 10,
          mesures: 25,
          devis_envoye: 45,
          negociation: 65,
          gagne: 100,
          perdu: 0,
        }[stage],
        lost_reason:
          stage === 'perdu'
            ? pick([
                'Prix trop élevé',
                'Délai trop long',
                'Choix d’un concurrent',
                'Projet reporté',
              ])
            : null,
        source: pick([
          'bouche_a_oreille',
          'facebook',
          'whatsapp',
          'site_web',
          'architecte',
          'passage',
        ] as const),
        assigned_to: pick(salesReps).id,
        expected_close_date: day(off + int(20, 60)),
        notes: `${typeLabel[type]} — ${pick(LOME_DISTRICTS)}`,
      },
      at(off, 11),
    );
    if ((stage === 'devis_envoye' || stage === 'negociation' || stage === 'perdu') && known) {
      buildQuote(
        known.id,
        type,
        off + 3,
        stage === 'perdu' ? 'refuse' : 'envoye',
        lead.id,
        `${pick(STREETS)}, Lomé`,
      );
    }
    if (stage === 'mesures' || stage === 'nouveau') {
      put('activities', {
        type: stage === 'mesures' ? 'metre' : 'appel',
        subject: stage === 'mesures' ? `Prise de mesures — ${name}` : `Rappeler ${name}`,
        lead_id: lead.id,
        client_id: known?.id ?? null,
        assigned_to: secretaryUser.id,
        due_at: at(int(0, 10), int(8, 16)),
      });
    }
  }

  const projectAges = Array.from({ length: 120 }, () => int(1, 540)).sort((a, b) => b - a);
  const statusFor = (age: number): EntityOf<'projects'>['status'] => {
    if (age > 100) return chance(0.06) ? 'annule' : chance(0.05) ? 'sav' : 'termine';
    if (age > 55) return pick(['termine', 'termine', 'en_pose', 'pret_pose'] as const);
    if (age > 20)
      return pick(['en_production', 'en_production', 'pret_pose', 'en_pose', 'mesures'] as const);
    return pick(['a_planifier', 'mesures', 'mesures', 'en_production'] as const);
  };
  const activeProjects: EntityOf<'projects'>[] = [];
  let woCounter = 1;
  projectAges.forEach((age, idx) => {
    const client = pick(clients);
    const type = pick(weightedTypes);
    const status = statusFor(age);
    const start = -age;
    const durationDays = type === 'dallage' || type === 'facade' ? int(35, 70) : int(15, 40);
    const site = `${pick(STREETS)}, ${client.district ?? client.city}, ${client.city}`;
    const built = buildQuote(
      client.id,
      type,
      start,
      status === 'annule' && chance(0.5) ? 'refuse' : 'accepte',
      null,
      site,
    );
    const order = put(
      'orders',
      {
        number: 'TMP',
        quote_id: built.quote.id,
        client_id: client.id,
        status:
          status === 'annule'
            ? 'annulee'
            : status === 'termine' || status === 'sav'
              ? 'posee'
              : status === 'en_pose'
                ? 'livree'
                : status === 'pret_pose'
                  ? 'prete'
                  : status === 'en_production'
                    ? 'en_production'
                    : 'confirmee',
        order_date: day(start + int(2, 7)),
        expected_date: day(start + durationDays),
        deposit_amount: Math.round(built.quote.total * 0.5),
        total: built.quote.total,
      },
      at(start + 3, 9),
    );
    const materialCost = Math.round(built.cost * 0.62);
    const laborCost = Math.round(built.cost * 0.25);
    const done = status === 'termine' || status === 'sav';
    const project = put(
      'projects',
      {
        code: 'TMP',
        name: `${typeLabel[type]} — ${client.name}`,
        client_id: client.id,
        order_id: order.id,
        quote_id: built.quote.id,
        type,
        status,
        manager_id: pick([workshopChief, poseChief, ...salesReps]).id,
        site_address: site,
        city: client.city,
        planned_start: day(start + 7),
        planned_end: day(start + durationDays),
        actual_start: age > 20 ? day(start + int(7, 12)) : null,
        actual_end: done ? day(start + durationDays + int(-3, 12)) : null,
        sale_amount: built.subtotal,
        estimated_cost: built.cost,
        material_cost: done || status === 'en_pose' ? materialCost : Math.round(materialCost * 0.6),
        labor_cost: done ? laborCost : Math.round(laborCost * 0.4),
        subcontract_cost: chance(0.1) ? round(built.cost * 0.05, 1000) : 0,
        transport_cost: Math.round(built.cost * 0.05),
        progress: {
          a_planifier: 0,
          mesures: 10,
          en_production: 45,
          pret_pose: 70,
          en_pose: 85,
          termine: 100,
          sav: 100,
          annule: 0,
        }[status],
      },
      at(start + 3, 9),
    );
    if (status !== 'annule' && status !== 'termine' && status !== 'sav')
      activeProjects.push(project);

    if (status === 'annule') return;

    // Facture d'acompte (50 %) + encaissement
    const depositTtc = order.deposit_amount;
    const depositHt = Math.round(depositTtc / 1.18);
    const depositInvoice = put(
      'invoices',
      {
        number: 'TMP',
        client_id: client.id,
        order_id: order.id,
        project_id: project.id,
        type: 'acompte',
        status: 'payee',
        issue_date: order.order_date,
        due_date: order.order_date,
        subtotal: depositHt,
        tax_amount: depositTtc - depositHt,
        total: depositTtc,
        amount_paid: depositTtc,
      },
      at(start + 3, 10),
    );
    put('invoice_lines', {
      invoice_id: depositInvoice.id,
      position: 0,
      description: `Acompte 50 % sur devis — ${typeLabel[type]}`,
      quantity: 1,
      unit: 'forfait',
      unit_price: depositHt,
      total: depositHt,
    });
    const m1: PaymentMethod = pick(['especes', 'virement', 'virement', 'cheque', 'mobile_money']);
    put('payments', {
      invoice_id: depositInvoice.id,
      client_id: client.id,
      amount: depositTtc,
      method: m1,
      paid_at: order.order_date,
      reference:
        m1 === 'cheque'
          ? `CHQ ${int(1000000, 9999999)}`
          : m1 === 'virement'
            ? `VIR ${int(100000, 999999)}`
            : null,
      cheque_due_date: m1 === 'cheque' ? order.order_date : null,
      cash_account_id: accountFor(m1).id,
    });

    // Facture finale quand la pose est terminée (ou en cours)
    if (done || status === 'en_pose') {
      const finalOff = done ? start + durationDays + int(0, 10) : -int(1, 12);
      const remainingTtc = built.quote.total - depositTtc;
      const remainingHt = Math.round(remainingTtc / 1.18);
      const dueOff = finalOff + (client.payment_terms_days || 15);
      const settled = done && (age > 70 ? chance(0.93) : chance(0.55));
      const partial = !settled && chance(0.4);
      const paid = settled ? remainingTtc : partial ? round(remainingTtc * 0.4, 500) : 0;
      const finalInvoice = put(
        'invoices',
        {
          number: 'TMP',
          client_id: client.id,
          order_id: order.id,
          project_id: project.id,
          type: 'finale',
          status: settled
            ? 'payee'
            : dueOff < 0
              ? 'en_retard'
              : partial
                ? 'partiellement_payee'
                : 'emise',
          issue_date: day(Math.min(finalOff, 0)),
          due_date: day(Math.min(dueOff, 30)),
          subtotal: remainingHt,
          tax_amount: remainingTtc - remainingHt,
          total: remainingTtc,
          amount_paid: paid,
          reminder_level: !settled && dueOff < 0 ? Math.min(3, Math.floor(-dueOff / 15)) : 0,
        },
        at(Math.min(finalOff, 0), 10),
      );
      put('invoice_lines', {
        invoice_id: finalInvoice.id,
        position: 0,
        description: `${typeLabel[type]} — solde après pose`,
        quantity: 1,
        unit: 'forfait',
        unit_price: remainingHt,
        total: remainingHt,
      });
      if (paid > 0) {
        const m2: PaymentMethod = pick(['especes', 'virement', 'cheque', 'mobile_money']);
        const paidOff = Math.min(0, dueOff + int(-10, 12));
        put('payments', {
          invoice_id: finalInvoice.id,
          client_id: client.id,
          amount: paid,
          method: m2,
          paid_at: day(paidOff),
          reference: m2 === 'cheque' ? `CHQ ${int(1000000, 9999999)}` : null,
          cheque_due_date: m2 === 'cheque' ? day(paidOff + int(0, 30)) : null,
          cash_account_id: accountFor(m2).id,
        });
      }
    }

    // Pose
    if (status === 'pret_pose' || status === 'en_pose' || done) {
      const team = posers.slice(1).filter(() => chance(0.5));
      const poseOff = start + durationDays - int(2, 6);
      put('installations', {
        project_id: project.id,
        team_lead_id: poseChief.id,
        team_member_ids: team.map((p) => p.id),
        vehicle: pick(['Camion plateau TG-4521-AB', 'Pick-up TG-7781-AC', 'Fourgon TG-1290-AD']),
        scheduled_date: day(
          status === 'pret_pose' ? int(1, 10) : status === 'en_pose' ? 0 : poseOff,
        ),
        start_time: pick(['07:30', '08:00', '13:30']),
        status: done ? 'terminee' : status === 'en_pose' ? 'en_cours' : 'planifiee',
        reception_signed_at: done ? at(poseOff + 1, 16) : null,
        signed_by: done ? client.name : null,
        reserves: done && chance(0.15) ? 'Joint à reprendre sur une marche.' : null,
      });
    }

    // Ordre de fabrication pour les projets en cours d'atelier
    if (status === 'en_production' || status === 'pret_pose' || status === 'mesures') {
      const wo = put('work_orders', {
        number: `OF-${year}-${String(woCounter++).padStart(4, '0')}`,
        project_id: project.id,
        order_id: order.id,
        status:
          status === 'pret_pose' ? 'termine' : status === 'en_production' ? 'en_cours' : 'planifie',
        priority: pick(['normale', 'normale', 'haute', 'urgente'] as const),
        planned_start: day(start + 8),
        planned_end: day(start + durationDays - 5),
        actual_end: status === 'pret_pose' ? day(-int(1, 8)) : null,
      });
      const ops = [
        'debitage',
        'decoupe',
        'faconnage',
        'polissage',
        'finition',
        'controle_qualite',
        'emballage',
      ] as const;
      const progressIdx =
        status === 'pret_pose' ? ops.length : status === 'en_production' ? int(1, 5) : 0;
      ops.forEach((op, seq) => {
        put('operations', {
          work_order_id: wo.id,
          type: op,
          machine_id: null,
          operator_id: pick(operators).id,
          status:
            seq < progressIdx
              ? 'termine'
              : seq === progressIdx
                ? status === 'en_production'
                  ? 'en_cours'
                  : 'en_attente'
                : 'en_attente',
          sequence: seq,
          planned_minutes: int(30, 240),
          actual_minutes: seq < progressIdx ? int(30, 260) : null,
          started_at: seq <= progressIdx && status !== 'mesures' ? at(-int(1, 10), 8) : null,
          finished_at: seq < progressIdx ? at(-int(0, 5), 15) : null,
        });
      });
    }

    if (status === 'sav' || (done && chance(0.06))) {
      put('after_sales_tickets', {
        number: 'TMP',
        project_id: project.id,
        client_id: client.id,
        title: pick([
          'Fissure sur une dalle',
          'Tache sur le plan de travail',
          'Joint défectueux',
          'Marche descellée',
          'Repolissage demandé',
        ]),
        description: 'Signalé par le client par téléphone.',
        status: status === 'sav' ? pick(['ouvert', 'planifie', 'en_cours'] as const) : 'resolu',
        priority: pick(['normale', 'haute'] as const),
        under_warranty: chance(0.8),
        opened_at: day(-int(1, 60)),
        resolved_at: status === 'sav' ? null : day(-int(0, 20)),
        cost: status === 'sav' ? 0 : round(int(15000, 120000), 1000),
        assigned_to: poseChief.id,
      });
    }

    // Tâches de projet (Gantt) pour les projets actifs
    if (status !== 'termine' && status !== 'sav') {
      const tasks = [
        'Prise de mesures',
        'Validation du calepinage',
        'Débit et façonnage',
        'Livraison',
        'Pose',
        'Réception client',
      ];
      let prev: string | null = null;
      tasks.forEach((title, pos) => {
        const t = put('project_tasks', {
          project_id: project.id,
          title,
          status:
            pos * 17 < project.progress
              ? 'fait'
              : pos * 17 < project.progress + 17
                ? 'en_cours'
                : 'a_faire',
          assignee_id: pos < 3 ? workshopChief.id : poseChief.id,
          start_date: day(start + 7 + Math.round((pos * durationDays) / 7)),
          due_date: day(start + 7 + Math.round(((pos + 1) * durationDays) / 7)),
          depends_on_id: prev,
          position: pos,
        });
        prev = t.id;
      });
    }
    void idx;
  });

  // Tranches : 300, liées aux matières et à quelques blocs
  for (let i = 0; i < 300; i++) {
    const mat = i < 40 ? materials[i]! : pick(materials);
    const block = chance(0.25) ? pick(blocks.filter((b) => b.material_id === mat.id)) : undefined;
    const thickness = pick(mat.thicknesses_mm);
    const length = mat.family === 'ceramique' ? 3200 : int(2400, 3200);
    const width = mat.family === 'ceramique' ? 1600 : int(1400, 2000);
    const r = rand();
    const status: EntityOf<'slabs'>['status'] =
      r < 0.6
        ? 'disponible'
        : r < 0.74
          ? 'reservee'
          : r < 0.8
            ? 'en_decoupe'
            : r < 0.98
              ? 'vendue'
              : 'rebut';
    const reserved =
      (status === 'reservee' || status === 'en_decoupe') && activeProjects.length
        ? pick(activeProjects)
        : null;
    const m2 = area(length, width);
    put(
      'slabs',
      {
        code: `TR-${String(i + 1).padStart(5, '0')}`,
        material_id: mat.id,
        block_id: block?.id ?? null,
        lot: block?.lot ?? `L${int(1000, 9999)}`,
        length_mm: length,
        width_mm: width,
        thickness_mm: thickness,
        area_m2: m2,
        finish: pick(mat.finishes),
        location_id: status === 'vendue' ? null : pick(chevalets).id,
        status,
        reserved_project_id: reserved?.id ?? null,
        unit_cost: Math.round(m2 * mat.cmup_m2),
        received_at: day(-int(5, 520)),
      },
      at(-int(5, 520), 9),
    );
  }

  // Chutes réutilisables
  for (let i = 0; i < 50; i++) {
    const slab = pick(out.slabs.filter((s) => s.status === 'vendue' || s.status === 'en_decoupe'));
    const l = round(int(300, 1400), 10);
    const w = round(int(200, 700), 10);
    put('offcuts', {
      code: `CH-${String(i + 1).padStart(4, '0')}`,
      material_id: slab.material_id,
      slab_id: slab.id,
      length_mm: l,
      width_mm: w,
      thickness_mm: slab.thickness_mm,
      area_m2: area(l, w),
      location_id: pick(racks).id,
      status: chance(0.82) ? 'disponible' : pick(['reservee', 'utilisee'] as const),
    });
  }

  CONSUMABLES.forEach((c, i) => {
    put('consumables', {
      code: `CON-${String(i + 1).padStart(3, '0')}`,
      name: c.name,
      category: c.category,
      unit: c.unit,
      quantity: chance(0.2)
        ? Math.round(c.threshold * rand() * 0.9)
        : Math.round(c.threshold * (1.3 + rand() * 3)),
      alert_threshold: c.threshold,
      unit_cost: c.cost,
      supplier_id:
        c.category === 'colle' || c.category === 'mastic' || c.category === 'resine'
          ? suppliers[9]!.id
          : c.category === 'disque' || c.category === 'meule' || c.category === 'abrasif'
            ? suppliers[8]!.id
            : suppliers[7]!.id,
      location_id: magasin.id,
    });
  });

  // Machines & maintenance
  for (const m of MACHINES) {
    const machine = put('machines', {
      code: m.code,
      name: m.name,
      type: m.type,
      brand: m.brand,
      model: m.model,
      serial_number: `${m.brand.slice(0, 3).toUpperCase()}-${int(10000, 99999)}`,
      purchase_date: day(-int(400, 2500)),
      hours_counter: int(1500, 18000),
      status: m.code === 'POL-01' && chance(0.5) ? 'en_maintenance' : 'en_service',
      next_maintenance_date: day(int(-5, 45)),
      location: 'Atelier principal',
    });
    for (let k = 0; k < 4; k++) {
      const off = -int(10, 500);
      put('maintenance', {
        machine_id: machine.id,
        type: k === 3 && chance(0.4) ? 'panne' : 'preventive',
        scheduled_date: day(off),
        done_date: day(off + int(0, 3)),
        description: pick([
          'Vidange et graissage',
          'Remplacement des courroies',
          'Contrôle des axes',
          'Changement de buse',
          'Réglage du laser',
          'Remplacement roulement broche',
        ]),
        cost: round(int(25000, 450000), 1000),
        downtime_hours: int(1, 16),
        technician: pick(['Technicien interne', 'Breton Service Afrique', 'Atelier mécanique Bè']),
        status: 'realisee',
      });
    }
    put('maintenance', {
      machine_id: machine.id,
      type: 'preventive',
      scheduled_date: machine.next_maintenance_date ?? day(10),
      description: 'Maintenance préventive trimestrielle',
      cost: 0,
      status: 'planifiee',
    });
  }
  // Ops : affecter des machines cohérentes
  const machineByType = (t: string) => out.machines.find((m) => m.type === t)?.id ?? null;
  for (const op of out.operations) {
    op.machine_id =
      op.type === 'debitage'
        ? machineByType('pont_scie')
        : op.type === 'decoupe'
          ? chance(0.5)
            ? machineByType('cnc')
            : machineByType('waterjet')
          : op.type === 'faconnage'
            ? machineByType('chanfreineuse')
            : op.type === 'polissage'
              ? machineByType('polisseuse')
              : null;
  }

  // Achats fournisseurs
  for (let i = 0; i < 24; i++) {
    const supplier = pick(suppliers.filter((s) => s.country !== 'Togo' || chance(0.3)));
    const off = -int(5, 520);
    const imported = supplier.country !== 'Togo';
    const status: EntityOf<'purchase_orders'>['status'] =
      off < -100
        ? 'recu'
        : off < -40
          ? pick(['recu', 'partiellement_recu'] as const)
          : pick(['envoye', 'brouillon', 'envoye'] as const);
    const po = put(
      'purchase_orders',
      {
        number: 'TMP',
        supplier_id: supplier.id,
        status,
        order_date: day(off),
        expected_date: day(off + supplier.lead_time_days),
        subtotal: 0,
        total: 0,
        container_number: imported ? `MSCU${int(1000000, 9999999)}` : null,
        customs_status: !imported
          ? 'non_applicable'
          : status === 'recu'
            ? 'dedouane'
            : status === 'partiellement_recu'
              ? 'au_port'
              : 'en_transit',
      },
      at(off, 9),
    );
    const mats = materials.filter((m) => supplier.categories.includes(m.family));
    let subtotal = 0;
    const lineCount = int(1, 4);
    for (let k = 0; k < lineCount; k++) {
      const mat = mats.length ? pick(mats) : pick(materials);
      const qty = int(20, 160);
      const total = qty * mat.purchase_price_m2;
      subtotal += total;
      put('po_lines', {
        purchase_order_id: po.id,
        material_id: mat.id,
        description: `${mat.name} — tranches ${pick(mat.thicknesses_mm) / 10} cm`,
        quantity: qty,
        unit: 'm2',
        unit_price: mat.purchase_price_m2,
        received_quantity:
          status === 'recu' ? qty : status === 'partiellement_recu' ? Math.round(qty * 0.5) : 0,
        total,
      });
    }
    po.subtotal = subtotal;
    po.freight_cost = imported ? round(subtotal * 0.08, 1000) : 0;
    po.customs_cost = imported ? round(subtotal * 0.12, 1000) : 0;
    po.other_costs = imported ? round(int(150000, 400000), 1000) : 0;
    po.total = po.subtotal + po.freight_cost + po.customs_cost + po.other_costs;
    if (status === 'recu' || status === 'partiellement_recu') {
      put('receptions', {
        purchase_order_id: po.id,
        received_at: day(off + supplier.lead_time_days),
        received_by: employeesByTitle['Magasinier']![0]!.id,
        is_partial: status === 'partiellement_recu',
        lines: out.po_lines
          .filter((l) => l.purchase_order_id === po.id)
          .map((l) => ({ po_line_id: l.id, quantity: l.received_quantity })),
      });
      const paidFully = off < -150 || chance(0.5);
      const invOff = off + supplier.lead_time_days;
      put('supplier_invoices', {
        number: `${supplier.code}-F${int(1000, 9999)}`,
        supplier_id: supplier.id,
        purchase_order_id: po.id,
        issue_date: day(invOff),
        due_date: day(invOff + supplier.payment_terms_days),
        total: po.total,
        amount_paid: paidFully ? po.total : 0,
        status: paidFully
          ? 'payee'
          : invOff + supplier.payment_terms_days < 0
            ? 'en_retard'
            : 'a_payer',
      });
    }
  }

  /* --------------------------- Dépenses & trésorerie --------------------------- */
  for (let m = 17; m >= 0; m--) {
    const monthStartOff = Math.round(
      (Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - m, 1) - refMidnight) / DAY,
    );
    const inMonth = (d: number) => Math.min(monthStartOff + d, 0);
    const recurring: [EntityOf<'expenses'>['category'], string, number, number, string][] = [
      ['loyer', 'Loyer atelier et showroom', 650000, 1, '622'],
      ['energie', 'Facture CEET électricité', round(int(420000, 780000), 500), 8, '605'],
      ['eau', 'Facture TdE eau', round(int(45000, 95000), 500), 9, '605'],
      ['telecom', 'Internet et téléphone (Togocom / Moov)', 85000, 5, '628'],
      ['carburant', 'Carburant véhicules de pose', round(int(180000, 340000), 500), 14, '605'],
      ['entretien', 'Entretien véhicules et atelier', round(int(40000, 220000), 500), 20, '624'],
    ];
    if (chance(0.5))
      recurring.push([
        'sous_traitance',
        'Sous-traitance transport grue',
        round(int(150000, 450000), 5000),
        18,
        '611',
      ]);
    if (m % 3 === 0)
      recurring.push([
        'impots_taxes',
        'Taxes et impôts (OTR)',
        round(int(300000, 900000), 5000),
        15,
        '64',
      ]);
    for (const [category, label, amount, d, account] of recurring) {
      const off = inMonth(d);
      if (monthStartOff + d > 0) continue;
      const method: PaymentMethod = category === 'carburant' ? 'especes' : 'virement';
      const acc = method === 'especes' ? caisse : orabank;
      const exp = put(
        'expenses',
        {
          category,
          label,
          amount,
          expense_date: day(off),
          cash_account_id: acc.id,
          payment_method: method,
          syscohada_account: account,
        },
        at(off, 12),
      );
      put('transactions', {
        cash_account_id: acc.id,
        type: 'decaissement',
        amount,
        occurred_at: exp.expense_date,
        label,
        category,
        expense_id: exp.id,
        reconciled: off < -30,
      });
    }
  }
  for (const p of monthlyPayroll) {
    const [y, mo] = p.period.split('-').map(Number) as [number, number];
    const payOff = Math.round((Date.UTC(y, mo, 0) - refMidnight) / DAY);
    if (payOff > 0) continue;
    put('transactions', {
      cash_account_id: orabank.id,
      type: 'decaissement',
      amount: p.net,
      occurred_at: day(payOff),
      label: `Salaires ${p.period}`,
      category: 'salaires',
      reconciled: payOff < -30,
    });
    put('transactions', {
      cash_account_id: orabank.id,
      type: 'decaissement',
      amount: p.employer + (p.gross - p.net),
      occurred_at: day(Math.min(payOff + 15, 0)),
      label: `CNSS et IRPP ${p.period}`,
      category: 'charges_sociales',
      reconciled: payOff < -30,
    });
  }
  for (const pay of out.payments) {
    put('transactions', {
      cash_account_id: pay.cash_account_id ?? caisse.id,
      type: 'encaissement',
      amount: pay.amount,
      occurred_at: pay.paid_at,
      label: `Encaissement client`,
      category: 'ventes',
      reference: pay.reference,
      payment_id: pay.id,
      reconciled: pay.paid_at < day(-30),
    });
  }
  for (const si of out.supplier_invoices.filter((s) => s.amount_paid > 0)) {
    put('transactions', {
      cash_account_id: orabank.id,
      type: 'decaissement',
      amount: si.amount_paid,
      occurred_at: si.due_date < day(0) ? si.due_date : day(0),
      label: `Règlement fournisseur ${si.number}`,
      category: 'achats',
      supplier_invoice_id: si.id,
      reconciled: true,
    });
  }
  for (const acc of out.cash_accounts) {
    acc.balance =
      acc.opening_balance +
      out.transactions
        .filter((t) => t.cash_account_id === acc.id)
        .reduce((s, t) => s + (t.type === 'encaissement' ? t.amount : -t.amount), 0);
  }

  /* -------------------------- Numérotation légale continue -------------------------- */
  const renumber = <T extends { number: string; created_at: string }>(
    rows: T[],
    prefix: string,
    dateOf: (r: T) => string,
    width = 4,
  ) => {
    const counters: Record<string, number> = {};
    [...rows]
      .sort(
        (a, b) => dateOf(a).localeCompare(dateOf(b)) || a.created_at.localeCompare(b.created_at),
      )
      .forEach((r) => {
        const y = dateOf(r).slice(0, 4);
        counters[y] = (counters[y] ?? 0) + 1;
        r.number = `${prefix}-${y}-${String(counters[y]).padStart(width, '0')}`;
      });
  };
  renumber(out.quotes, 'DEV', (q) => q.issue_date);
  renumber(out.orders, 'CMD', (o) => o.order_date);
  renumber(out.invoices, 'FAC', (i) => i.issue_date);
  renumber(out.purchase_orders, 'BC', (p) => p.order_date);
  renumber(out.after_sales_tickets, 'SAV', (t) => t.opened_at, 3);
  const projectCodes: Record<string, number> = {};
  [...out.projects]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .forEach((p) => {
      const y = p.created_at.slice(0, 4);
      projectCodes[y] = (projectCodes[y] ?? 0) + 1;
      p.code = `PRJ-${y}-${String(projectCodes[y]).padStart(3, '0')}`;
    });

  /* ------------------------------- Notifications ------------------------------- */
  const overdue = out.invoices.filter((i) => i.status === 'en_retard').length;
  const lowStock = out.consumables.filter((c) => c.quantity <= c.alert_threshold).length;
  const pendingLeaves = out.leaves.filter((l) => l.status === 'en_attente').length;
  const notifs: InputOf<'notifications'>[] = [
    {
      title: `${overdue} facture(s) en retard de paiement`,
      body: 'Relances graduées à envoyer.',
      level: 'danger',
      link: '/factures',
      entity: 'invoices',
    },
    {
      title: `${lowStock} consommable(s) sous le seuil d’alerte`,
      body: 'Pensez à passer commande.',
      level: 'warning',
      link: '/stock/consommables',
      entity: 'consumables',
    },
    {
      title: `${pendingLeaves} demande(s) de congé à valider`,
      level: 'info',
      link: '/rh/conges',
      entity: 'leaves',
    },
    {
      title: 'Maintenance préventive à planifier',
      body: 'Polisseuse à bande — contrôle trimestriel.',
      level: 'warning',
      link: '/machines',
      entity: 'machines',
    },
    {
      title: 'Nouveau prospect reçu via WhatsApp',
      body: 'Plan de travail en Calacatta Oro — Adidogomé.',
      level: 'success',
      link: '/prospects',
      entity: 'leads',
    },
    {
      title: 'Container MSCU en attente au port de Lomé',
      body: 'Dédouanement en cours.',
      level: 'info',
      link: '/achats/commandes',
      entity: 'purchase_orders',
      read_at: at(-1, 9),
    },
  ];
  notifs.forEach((n, i) => put('notifications', n, at(-i, 8)));

  // Revalidation finale (mutations post-création : numéros, totaux, hiérarchie)
  for (const name of ENTITY_NAMES) {
    const list = out[name] as EntityOf<typeof name>[];
    list.forEach((row, i) => {
      list[i] = entities[name].schema.parse(row) as EntityOf<typeof name>;
    });
  }
  return out;
}
