import { CalendarPlus, Plus, Target, UserPlus, Users } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';

/** A1 · Commercial — Clients & CRM (pipeline, agenda, segments). */
const manifest: ModuleManifest = {
  id: 'crm',
  title: 'Clients & CRM',
  owner: 'A1',
  nav: [
    {
      id: 'crm.clients',
      label: 'Clients',
      path: '/clients',
      icon: Users,
      section: 'commercial',
      order: 10,
      permission: 'clients.view',
      mobileTab: 2,
      keywords: ['client', 'fiche', 'architecte', 'promoteur', 'segment', 'étiquette'],
      description: 'Fiches clients et historique 360°.',
    },
    {
      id: 'crm.leads',
      label: 'Prospects',
      path: '/prospects',
      icon: Target,
      section: 'commercial',
      order: 20,
      permission: 'leads.view',
      keywords: ['pipeline', 'kanban', 'opportunité', 'perdu', 'gagné'],
      useBadge: () => useCount('leads', { where: { stage: 'nouveau' } }).data,
      description: 'Pipeline prospects en Kanban.',
    },
  ],
  routes: [
    { path: '/clients', load: () => import('./pages/ClientsPage') },
    {
      path: '/clients/nouveau',
      load: () => import('./pages/ClientFormPage'),
      permission: 'clients.create',
      title: 'Nouveau client',
    },
    { path: '/clients/:id', load: () => import('./pages/ClientDetailPage'), title: 'Fiche client' },
    {
      path: '/clients/:id/modifier',
      load: () => import('./pages/ClientFormPage'),
      permission: 'clients.update',
      title: 'Modifier le client',
    },
    { path: '/prospects', load: () => import('./pages/LeadsPage') },
    // L'entrée de menu « Agenda » (/agenda) est déclarée par le manifeste du tableau de bord.
    {
      path: '/agenda',
      load: () => import('./pages/AgendaPage'),
      permission: 'leads.view',
      title: 'Agenda',
    },
  ],
  commands: [
    {
      id: 'crm.new-client',
      label: 'Nouveau client',
      icon: UserPlus,
      path: '/clients/nouveau',
      permission: 'clients.create',
      keywords: ['créer', 'fiche'],
    },
    {
      id: 'crm.new-lead',
      label: 'Nouveau prospect',
      icon: Plus,
      path: '/prospects',
      permission: 'leads.create',
      keywords: ['demande', 'opportunité'],
    },
    {
      id: 'crm.agenda',
      label: 'Agenda : rappels du jour',
      icon: CalendarPlus,
      path: '/agenda',
      permission: 'leads.view',
      keywords: ['rappel', 'métré', 'rendez-vous', 'tâche'],
    },
  ],
};

export default manifest;
