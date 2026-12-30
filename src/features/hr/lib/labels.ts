import type { BadgeTone } from '@/components/ui/badge';
import type {
  Attendance,
  Employee,
  Incident,
  Leave,
  MedicalVisit,
  PpeIssue,
  Training,
} from '@/domain';

export const EMPLOYEE_STATUS_LABELS: Record<Employee['status'], string> = {
  actif: 'Actif',
  en_conge: 'En congé',
  suspendu: 'Suspendu',
  sorti: 'Sorti',
};
export const EMPLOYEE_STATUS_TONE: Record<Employee['status'], BadgeTone> = {
  actif: 'success',
  en_conge: 'info',
  suspendu: 'warning',
  sorti: 'neutral',
};

export const ATTENDANCE_LABELS: Record<Attendance['status'], string> = {
  present: 'Présent',
  retard: 'En retard',
  absent: 'Absent',
  conge: 'Congé',
  ferie: 'Férié',
  mission: 'Mission',
};
export const ATTENDANCE_TONE: Record<Attendance['status'], BadgeTone> = {
  present: 'success',
  retard: 'warning',
  absent: 'danger',
  conge: 'info',
  ferie: 'gold',
  mission: 'neutral',
};
/** Pastille du calendrier (jetons du design system uniquement). */
export const ATTENDANCE_CELL: Record<Attendance['status'], string> = {
  present: 'bg-success/70',
  retard: 'bg-warning/80',
  absent: 'bg-danger/80',
  conge: 'bg-info/70',
  ferie: 'bg-primary/60',
  mission: 'bg-muted-foreground/50',
};

export const LEAVE_TYPE_LABELS: Record<Leave['type'], string> = {
  annuel: 'Congé annuel',
  maladie: 'Maladie',
  maternite: 'Maternité',
  sans_solde: 'Sans solde',
  evenement_familial: 'Événement familial',
  autre: 'Autre',
};
export const LEAVE_STATUS_LABELS: Record<Leave['status'], string> = {
  en_attente: 'À valider',
  approuve: 'Approuvé',
  refuse: 'Refusé',
  annule: 'Annulé',
};
export const LEAVE_STATUS_TONE: Record<Leave['status'], BadgeTone> = {
  en_attente: 'warning',
  approuve: 'success',
  refuse: 'danger',
  annule: 'neutral',
};

export const PAYROLL_STATUS_LABELS = {
  brouillon: 'Brouillon',
  valide: 'Validée',
  paye: 'Payée',
} as const;
export const PAYROLL_STATUS_TONE: Record<keyof typeof PAYROLL_STATUS_LABELS, BadgeTone> = {
  brouillon: 'warning',
  valide: 'info',
  paye: 'success',
};

export const PPE_LABELS: Record<PpeIssue['item'], string> = {
  gants: 'Gants anti-coupure',
  lunettes: 'Lunettes de protection',
  masque_anti_silice: 'Masque anti-silice',
  chaussures: 'Chaussures de sécurité',
  casque: 'Casque',
  bouchons_oreilles: 'Bouchons d’oreilles',
  combinaison: 'Combinaison',
  autre: 'Autre',
};

export const TRAINING_TYPE_LABELS: Record<Training['type'], string> = {
  habilitation: 'Habilitation',
  formation: 'Formation',
  certification: 'Certification',
};

export const VISIT_TYPE_LABELS: Record<MedicalVisit['type'], string> = {
  embauche: "Visite d'embauche",
  periodique: 'Visite périodique',
  reprise: 'Visite de reprise',
  autre: 'Autre',
};
export const VISIT_RESULT_LABELS: Record<MedicalVisit['result'], string> = {
  apte: 'Apte',
  apte_avec_reserves: 'Apte avec réserves',
  inapte: 'Inapte',
};

export const INCIDENT_TYPE_LABELS: Record<Incident['type'], string> = {
  accident_travail: 'Accident du travail',
  presque_accident: 'Presque-accident',
  maladie_pro: 'Maladie professionnelle',
  autre: 'Autre',
};
export const SEVERITY_LABELS: Record<Incident['severity'], string> = {
  leger: 'Léger',
  moyen: 'Moyen',
  grave: 'Grave',
};
export const SEVERITY_TONE: Record<Incident['severity'], BadgeTone> = {
  leger: 'info',
  moyen: 'warning',
  grave: 'danger',
};

export const SKILL_LEVELS = ['Non formé', 'Débutant', 'Autonome', 'Confirmé', 'Formateur'];

export const fullName = (e: Pick<Employee, 'first_name' | 'last_name'>) =>
  `${e.first_name} ${e.last_name}`;
