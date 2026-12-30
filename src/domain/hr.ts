import { z } from 'zod';
import {
  defineEntity,
  zDate,
  zDecimal,
  zFk,
  zInt,
  zMoney,
  zPhone,
  zText,
  zTime,
  zTimestamp,
} from './common';

export const departments = defineEntity({
  table: 'departments',
  label: { one: 'Département', many: 'Départements' },
  resource: 'hr.employees',
  shape: {
    code: zText(),
    name: zText().min(2),
    manager_id: zFk('employees').nullable(),
    parent_id: zFk('departments').nullable(),
  },
  search: ['code', 'name'],
  unique: ['code'],
});

export const POSITION_CATEGORIES = [
  'direction',
  'production',
  'pose',
  'logistique',
  'commercial',
  'administratif',
] as const;

export const positions = defineEntity({
  table: 'positions',
  label: { one: 'Poste', many: 'Postes' },
  resource: 'hr.employees',
  shape: {
    title: zText().min(2),
    department_id: zFk('departments'),
    category: z.enum(POSITION_CATEGORIES),
  },
  search: ['title'],
});

export const CONTRACT_TYPES = ['cdi', 'cdd', 'journalier', 'interim', 'stage'] as const;
export const CONTRACT_TYPE_LABELS: Record<(typeof CONTRACT_TYPES)[number], string> = {
  cdi: 'CDI',
  cdd: 'CDD',
  journalier: 'Journalier',
  interim: 'Intérim',
  stage: 'Stage',
};

export const employees = defineEntity({
  table: 'employees',
  label: { one: 'Employé', many: 'Employés' },
  resource: 'hr.employees',
  shape: {
    matricule: zText(),
    first_name: zText().min(2),
    last_name: zText().min(2),
    gender: z.enum(['M', 'F']),
    birth_date: zDate().nullable(),
    phone: zPhone(),
    email: z.string().email().nullable(),
    address: zText().nullable(),
    photo_url: zText().nullable(),
    position_id: zFk('positions'),
    department_id: zFk('departments'),
    manager_id: zFk('employees').nullable(),
    hire_date: zDate(),
    contract_type: z.enum(CONTRACT_TYPES),
    status: z.enum(['actif', 'en_conge', 'suspendu', 'sorti']).default('actif'),
    cnss_number: zText().nullable(),
    id_card_number: zText().nullable(),
    emergency_contact: zText().nullable(),
    /** Contenu du QR code de pointage. */
    qr_code: zText(),
    /** Matrice de compétences : type de machine → niveau 0 à 4. */
    skills: z.record(z.string(), z.number().int().min(0).max(4)).default({}),
  },
  search: ['matricule', 'first_name', 'last_name', 'phone'],
  indexes: ['status', 'contract_type'],
  unique: ['matricule', 'qr_code'],
});

/**
 * Contrats : contiennent le SALAIRE et le RIB.
 * Ressource séparée `hr.contracts` pour que la Secrétaire ne les voie pas (RLS).
 */
export const contracts = defineEntity({
  table: 'contracts',
  label: { one: 'Contrat', many: 'Contrats' },
  resource: 'hr.contracts',
  shape: {
    employee_id: zFk('employees'),
    type: z.enum(CONTRACT_TYPES),
    start_date: zDate(),
    end_date: zDate().nullable(),
    trial_end_date: zDate().nullable(),
    base_salary: zMoney(),
    daily_rate: zMoney().nullable(),
    weekly_hours: zDecimal().default(40),
    bank_name: zText().nullable(),
    rib: zText().nullable(),
    status: z.enum(['actif', 'termine', 'resilie']).default('actif'),
  },
  indexes: ['status', 'end_date'],
});

export const ATTENDANCE_STATUSES = [
  'present',
  'retard',
  'absent',
  'conge',
  'ferie',
  'mission',
] as const;

export const attendances = defineEntity({
  table: 'attendances',
  label: { one: 'Pointage', many: 'Présences' },
  resource: 'hr.attendance',
  shape: {
    employee_id: zFk('employees'),
    work_date: zDate(),
    check_in: zTime().nullable(),
    check_out: zTime().nullable(),
    status: z.enum(ATTENDANCE_STATUSES),
    late_minutes: zInt().nonnegative().default(0),
    overtime_minutes: zInt().nonnegative().default(0),
    source: z.enum(['manuel', 'qr', 'import']).default('manuel'),
    notes: zText().nullable(),
  },
  indexes: ['work_date', 'status'],
  unique: ['employee_id,work_date'],
});

export const LEAVE_TYPES = [
  'annuel',
  'maladie',
  'maternite',
  'sans_solde',
  'evenement_familial',
  'autre',
] as const;

export const leaves = defineEntity({
  table: 'leaves',
  label: { one: 'Congé', many: 'Congés' },
  resource: 'hr.leaves',
  shape: {
    employee_id: zFk('employees'),
    type: z.enum(LEAVE_TYPES),
    start_date: zDate(),
    end_date: zDate(),
    days: zDecimal(),
    status: z.enum(['en_attente', 'approuve', 'refuse', 'annule']).default('en_attente'),
    reason: zText().nullable(),
    approved_by: zFk('users').nullable(),
    approved_at: zTimestamp().nullable(),
  },
  indexes: ['status', 'start_date'],
});

export const leaveBalances = defineEntity({
  table: 'leave_balances',
  label: { one: 'Solde de congés', many: 'Soldes de congés' },
  resource: 'hr.leaves',
  shape: {
    employee_id: zFk('employees'),
    year: zInt(),
    acquired: zDecimal(),
    taken: zDecimal().default(0),
    carried_over: zDecimal().default(0),
  },
  unique: ['employee_id,year'],
});

export const payrollRuns = defineEntity({
  table: 'payroll_runs',
  label: { one: 'Paie mensuelle', many: 'Paies' },
  resource: 'hr.payroll',
  shape: {
    /** Période « AAAA-MM ». */
    period: z.string().regex(/^\d{4}-\d{2}$/),
    status: z.enum(['brouillon', 'valide', 'paye']).default('brouillon'),
    run_date: zDate().nullable(),
    total_gross: zMoney().default(0),
    total_net: zMoney().default(0),
    total_employer_charges: zMoney().default(0),
    validated_by: zFk('users').nullable(),
  },
  unique: ['period'],
});

export const payslips = defineEntity({
  table: 'payslips',
  label: { one: 'Bulletin de paie', many: 'Bulletins de paie' },
  resource: 'hr.payroll',
  shape: {
    payroll_run_id: zFk('payroll_runs'),
    employee_id: zFk('employees'),
    base_salary: zMoney(),
    gross: zMoney(),
    employee_deductions: zMoney(),
    employer_charges: zMoney(),
    net: zMoney(),
    worked_days: zDecimal(),
    overtime_hours: zDecimal().default(0),
    status: z.enum(['brouillon', 'valide', 'paye']).default('brouillon'),
    paid_at: zDate().nullable(),
  },
  unique: ['payroll_run_id,employee_id'],
});

export const payslipItems = defineEntity({
  table: 'payslip_items',
  label: { one: 'Rubrique de paie', many: 'Rubriques de paie' },
  resource: 'hr.payroll',
  shape: {
    payslip_id: zFk('payslips'),
    code: zText(),
    label: zText(),
    kind: z.enum(['gain', 'retenue', 'cotisation_salariale', 'cotisation_patronale']),
    base: zMoney().nullable(),
    rate: zDecimal().nullable(),
    amount: zMoney(),
  },
});

export const advancesLoans = defineEntity({
  table: 'advances_loans',
  label: { one: 'Avance / prêt', many: 'Avances et prêts' },
  resource: 'hr.payroll',
  shape: {
    employee_id: zFk('employees'),
    type: z.enum(['avance', 'pret']),
    amount: zMoney(),
    granted_at: zDate(),
    installments: zInt().min(1).default(1),
    monthly_deduction: zMoney(),
    remaining: zMoney(),
    status: z.enum(['en_cours', 'solde', 'annule']).default('en_cours'),
    reason: zText().nullable(),
  },
  indexes: ['status'],
});

export const PPE_ITEMS = [
  'gants',
  'lunettes',
  'masque_anti_silice',
  'chaussures',
  'casque',
  'bouchons_oreilles',
  'combinaison',
  'autre',
] as const;

export const ppeIssues = defineEntity({
  table: 'ppe_issues',
  label: { one: 'EPI remis', many: 'EPI remis' },
  resource: 'hr.safety',
  shape: {
    employee_id: zFk('employees'),
    item: z.enum(PPE_ITEMS),
    quantity: zInt().positive().default(1),
    issued_at: zDate(),
    expiry_date: zDate().nullable(),
    notes: zText().nullable(),
  },
  indexes: ['expiry_date'],
});

export const trainings = defineEntity({
  table: 'trainings',
  label: { one: 'Formation', many: 'Formations et habilitations' },
  resource: 'hr.safety',
  shape: {
    employee_id: zFk('employees'),
    title: zText(),
    type: z.enum(['habilitation', 'formation', 'certification']),
    provider: zText().nullable(),
    obtained_at: zDate(),
    expires_at: zDate().nullable(),
    notes: zText().nullable(),
  },
  search: ['title'],
  indexes: ['expires_at'],
});

export const medicalVisits = defineEntity({
  table: 'medical_visits',
  label: { one: 'Visite médicale', many: 'Visites médicales' },
  resource: 'hr.safety',
  shape: {
    employee_id: zFk('employees'),
    type: z.enum(['embauche', 'periodique', 'reprise', 'autre']),
    visit_date: zDate(),
    next_visit_date: zDate().nullable(),
    result: z.enum(['apte', 'apte_avec_reserves', 'inapte']),
    notes: zText().nullable(),
  },
  indexes: ['next_visit_date'],
});

export const incidents = defineEntity({
  table: 'incidents',
  label: { one: 'Incident', many: 'Accidents et incidents' },
  resource: 'hr.safety',
  shape: {
    employee_id: zFk('employees').nullable(),
    type: z.enum(['accident_travail', 'presque_accident', 'maladie_pro', 'autre']),
    occurred_at: zTimestamp(),
    location: zText().nullable(),
    description: zText(),
    severity: z.enum(['leger', 'moyen', 'grave']),
    lost_days: zInt().nonnegative().default(0),
    actions: zText().nullable(),
  },
  indexes: ['occurred_at'],
});

export const evaluations = defineEntity({
  table: 'evaluations',
  label: { one: 'Évaluation', many: 'Évaluations annuelles' },
  resource: 'hr.employees',
  shape: {
    employee_id: zFk('employees'),
    year: zInt(),
    evaluator_id: zFk('employees').nullable(),
    score: zInt().min(0).max(100),
    strengths: zText().nullable(),
    improvements: zText().nullable(),
    objectives: zText().nullable(),
  },
  unique: ['employee_id,year'],
});
