import { DatabaseBackup, ScrollText, Settings, ShieldCheck, UserCog } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';

/** Fondation — Système : utilisateurs, rôles, paramètres, audit, sauvegardes. */
const manifest: ModuleManifest = {
  id: 'system',
  title: 'Système',
  owner: 'foundation',
  nav: [
    {
      id: 'system.users',
      label: 'Utilisateurs',
      path: '/systeme/utilisateurs',
      icon: UserCog,
      section: 'system',
      order: 10,
      permission: 'system.users.view',
    },
    {
      id: 'system.roles',
      label: 'Rôles & permissions',
      path: '/systeme/roles',
      icon: ShieldCheck,
      section: 'system',
      order: 20,
      permission: 'system.roles.view',
      keywords: ['RBAC', 'droits'],
    },
    {
      id: 'system.settings',
      label: 'Paramètres',
      path: '/systeme/parametres',
      icon: Settings,
      section: 'system',
      order: 30,
      permission: 'system.settings.view',
      keywords: ['thème', 'société', 'TVA', 'logo'],
    },
    {
      id: 'system.audit',
      label: "Journal d'audit",
      path: '/systeme/audit',
      icon: ScrollText,
      section: 'system',
      order: 40,
      permission: 'system.audit.view',
      keywords: ['historique', 'traçabilité'],
    },
    {
      id: 'system.backups',
      label: 'Sauvegardes',
      path: '/systeme/sauvegardes',
      icon: DatabaseBackup,
      section: 'system',
      order: 50,
      permission: 'system.backups.view',
      description: 'Sauvegardes automatiques planifiées et restauration en un clic.',
      planned: [
        'Sauvegarde locale + dossier externe ou cloud',
        'Restauration en un clic',
        'Export et import complets',
      ],
    },
  ],
  routes: [
    { path: '/systeme/utilisateurs', load: () => import('./pages/UsersPage') },
    { path: '/systeme/roles', load: () => import('./pages/RolesPage') },
    { path: '/systeme/parametres', load: () => import('./pages/SettingsPage') },
    { path: '/systeme/audit', load: () => import('./pages/AuditPage') },
  ],
};

export default manifest;
