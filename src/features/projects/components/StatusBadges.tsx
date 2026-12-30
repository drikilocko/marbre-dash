import { Badge, type BadgeTone } from '@/components/ui/badge';
import { PROJECT_STATUS_LABELS, type AfterSalesTicket, type Installation, type Project } from '@/domain';

export const PROJECT_STATUS_TONES: Record<Project['status'], BadgeTone> = {
  a_planifier: 'neutral',
  mesures: 'info',
  en_production: 'gold',
  pret_pose: 'info',
  en_pose: 'gold',
  termine: 'success',
  sav: 'warning',
  annule: 'danger',
};

export function ProjectStatusBadge({ status, late }: { status: Project['status']; late?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <Badge tone={PROJECT_STATUS_TONES[status]}>{PROJECT_STATUS_LABELS[status]}</Badge>
      {late && <Badge tone="danger">En retard</Badge>}
    </span>
  );
}

export const INSTALLATION_STATUS_LABELS: Record<Installation['status'], string> = {
  planifiee: 'Planifiée',
  en_cours: 'En cours',
  terminee: 'Terminée',
  reportee: 'Reportée',
};
export const INSTALLATION_STATUS_TONES: Record<Installation['status'], BadgeTone> = {
  planifiee: 'info',
  en_cours: 'gold',
  terminee: 'success',
  reportee: 'warning',
};

export function InstallationStatusBadge({ status }: { status: Installation['status'] }) {
  return <Badge tone={INSTALLATION_STATUS_TONES[status]}>{INSTALLATION_STATUS_LABELS[status]}</Badge>;
}

export const TICKET_STATUS_LABELS: Record<AfterSalesTicket['status'], string> = {
  ouvert: 'Ouvert',
  planifie: 'Planifié',
  en_cours: 'En cours',
  resolu: 'Résolu',
  clos: 'Clos',
};
export const TICKET_STATUS_TONES: Record<AfterSalesTicket['status'], BadgeTone> = {
  ouvert: 'danger',
  planifie: 'info',
  en_cours: 'gold',
  resolu: 'success',
  clos: 'neutral',
};
export const PRIORITY_LABELS: Record<AfterSalesTicket['priority'], string> = {
  basse: 'Basse',
  normale: 'Normale',
  haute: 'Haute',
  urgente: 'Urgente',
};
export const PRIORITY_TONES: Record<AfterSalesTicket['priority'], BadgeTone> = {
  basse: 'neutral',
  normale: 'info',
  haute: 'warning',
  urgente: 'danger',
};
