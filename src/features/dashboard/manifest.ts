import { CalendarDays, LayoutDashboard } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';

/** V2 · Tableau de bord direction (« Activité en direct »). */
const manifest: ModuleManifest = {
  id: 'dashboard',
  title: 'Tableau de bord',
  owner: 'V2',
  nav: [
    {
      id: 'dashboard.home',
      label: 'Tableau de bord',
      shortLabel: 'Accueil',
      path: '/',
      icon: LayoutDashboard,
      section: 'overview',
      order: 10,
      permission: 'dashboard.view',
      mobileTab: 1,
      keywords: ['accueil', 'kpi', 'direction'],
      description: 'Le tableau de bord de direction en temps réel.',
    },
    {
      id: 'dashboard.agenda',
      label: 'Agenda',
      path: '/agenda',
      icon: CalendarDays,
      section: 'overview',
      order: 20,
      permission: 'leads.view',
      keywords: ['rendez-vous', 'métré', 'relance', 'tâches'],
      description: 'Rendez-vous de métré, relances et tâches de l’équipe.',
    },
  ],
  routes: [{ path: '/', load: () => import('./pages/DashboardPage'), title: 'Tableau de bord' }],
};

export default manifest;
