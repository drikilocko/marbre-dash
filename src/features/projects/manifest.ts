import {
  CalendarPlus,
  CalendarRange,
  FolderKanban,
  FolderPlus,
  LifeBuoy,
  Smartphone,
} from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';
import { todayIso } from '@/lib/format';
import { OPEN_PROJECT_STATUSES } from './api/planning';

/** Badge : projets dont la fin prévue est dépassée et qui ne sont ni terminés ni annulés. */
function useLateProjectsBadge() {
  return useCount('projects', {
    where: { status: [...OPEN_PROJECT_STATUSES], actual_end: null },
    ranges: [{ field: 'planned_end', lt: todayIso() }],
  }).data;
}

function useOpenTicketsBadge() {
  return useCount('after_sales_tickets', { where: { status: ['ouvert', 'planifie', 'en_cours'] } }).data;
}

function useTodayPosesBadge() {
  return useCount('installations', {
    where: { scheduled_date: todayIso(), status: ['planifiee', 'en_cours'] },
  }).data;
}

/** A4 · Chantiers — Projets, planning de pose, SAV, vue Terrain (téléphone). */
const manifest: ModuleManifest = {
  id: 'projects',
  title: 'Projets & chantiers',
  owner: 'A4',
  nav: [
    {
      id: 'projects.field',
      label: 'Terrain',
      path: '/terrain',
      icon: Smartphone,
      section: 'overview',
      order: 50,
      permission: 'projects.view',
      mobileTab: 3,
      keywords: ['mobile', 'téléphone', 'pointage', 'photo', 'PV', 'signature', 'poseur'],
      description: 'Mes chantiers du jour, photos, PV signé au doigt et pointage.',
      useBadge: useTodayPosesBadge,
    },
    {
      id: 'projects.list',
      label: 'Projets',
      path: '/projets',
      icon: FolderKanban,
      section: 'production',
      order: 10,
      permission: 'projects.view',
      mobileTab: 5,
      keywords: ['chantier', 'projet', 'rentabilité'],
      description: 'Chaque commande devient un projet.',
      useBadge: useLateProjectsBadge,
    },
    {
      id: 'projects.planning',
      label: 'Planning de pose',
      shortLabel: 'Planning',
      path: '/planning',
      icon: CalendarRange,
      section: 'production',
      order: 20,
      permission: 'projects.view',
      keywords: ['gantt', 'calendrier', 'équipe', 'véhicule', 'fiche de pose'],
      description: 'Gantt et calendrier des poses.',
    },
    {
      id: 'projects.sav',
      label: 'SAV & garantie',
      path: '/sav',
      icon: LifeBuoy,
      section: 'production',
      order: 50,
      permission: 'sav.view',
      keywords: ['ticket', 'garantie', 'intervention'],
      description: 'Tickets SAV, interventions et coûts.',
      useBadge: useOpenTicketsBadge,
    },
  ],
  routes: [
    { path: '/terrain', load: () => import('./pages/FieldPage') },
    { path: '/projets', load: () => import('./pages/ProjectsPage') },
    { path: '/projets/:id', load: () => import('./pages/ProjectDetailPage'), title: 'Fiche projet' },
    { path: '/planning', load: () => import('./pages/PlanningPage') },
    { path: '/planning/poses/:id', load: () => import('./pages/InstallationPage'), title: 'Fiche de pose' },
    { path: '/sav', load: () => import('./pages/SavPage') },
  ],
  commands: [
    { id: 'projects.new', label: 'Nouveau projet', icon: FolderPlus, path: '/projets?nouveau=1', permission: 'projects.create', keywords: ['chantier'] },
    { id: 'projects.new-pose', label: 'Planifier une pose', icon: CalendarPlus, path: '/planning?nouveau=1', permission: 'projects.create', keywords: ['équipe', 'véhicule'] },
    { id: 'projects.new-ticket', label: 'Nouveau ticket SAV', icon: LifeBuoy, path: '/sav?nouveau=1', permission: 'sav.create', keywords: ['réclamation', 'garantie'] },
    { id: 'projects.field', label: 'Mode terrain (téléphone)', icon: Smartphone, path: '/terrain', permission: 'projects.view', keywords: ['pointer', 'photo', 'PV'] },
  ],
};

export default manifest;
