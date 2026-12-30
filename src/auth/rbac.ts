import type { Resource } from '@/domain/common';

/**
 * RBAC — permissions de la forme `ressource.action`.
 *
 * - `*`               : tout (Administrateur)
 * - `clients.*`       : toutes les actions sur les clients
 * - `hr.*`            : toutes les ressources RH (hr.employees, hr.payroll…)
 * - `costs.view`      : voir les prix d'achat, coûts de revient et marges
 *
 * La même logique est implémentée en SQL (`public.has_permission`) pour la RLS Supabase.
 */
export const ACTIONS = ['view', 'create', 'update', 'delete', 'validate', 'export'] as const;
export type Action = (typeof ACTIONS)[number];
export type PermissionCode = `${Resource}.${Action}` | `${string}.*` | '*';

export const RESOURCE_LABELS: Record<Resource, string> = {
  dashboard: 'Tableau de bord',
  clients: 'Clients',
  leads: 'Prospects & agenda',
  quotes: 'Devis',
  orders: 'Commandes',
  invoices: 'Factures & avoirs',
  payments: 'Encaissements',
  projects: 'Projets & chantiers',
  sav: 'SAV & garantie',
  production: 'Production atelier',
  machines: 'Machines & maintenance',
  stock: 'Stock matière',
  suppliers: 'Fournisseurs',
  purchases: 'Achats',
  'hr.employees': 'RH · Dossiers employés',
  'hr.contracts': 'RH · Contrats & salaires',
  'hr.attendance': 'RH · Présences',
  'hr.leaves': 'RH · Congés',
  'hr.payroll': 'RH · Paie',
  'hr.safety': 'RH · Sécurité au travail',
  finance: 'Finances & trésorerie',
  reports: 'Rapports & analyses',
  documents: 'Documents',
  notifications: 'Notifications',
  costs: "Prix d'achat & marges",
  'system.users': 'Utilisateurs',
  'system.roles': 'Rôles & permissions',
  'system.settings': 'Paramètres',
  'system.audit': "Journal d'audit",
  'system.backups': 'Sauvegardes',
};

export const ACTION_LABELS: Record<Action, string> = {
  view: 'Voir',
  create: 'Créer',
  update: 'Modifier',
  delete: 'Supprimer',
  validate: 'Valider',
  export: 'Exporter',
};

export const ALL_RESOURCES = Object.keys(RESOURCE_LABELS) as Resource[];

/** Catalogue complet des permissions (pour l'écran des rôles et la table `permissions`). */
export function permissionCatalog(): {
  code: string;
  module: Resource;
  action: Action;
  label: string;
}[] {
  const out: { code: string; module: Resource; action: Action; label: string }[] = [];
  for (const module of ALL_RESOURCES) {
    const actions: readonly Action[] =
      module === 'costs' || module === 'dashboard' ? ['view'] : ACTIONS;
    for (const action of actions) {
      out.push({
        code: `${module}.${action}`,
        module,
        action,
        label: `${RESOURCE_LABELS[module]} — ${ACTION_LABELS[action]}`,
      });
    }
  }
  return out;
}

/** Une permission accordée couvre-t-elle la permission demandée ? */
export function grants(granted: string, requested: string): boolean {
  if (granted === '*' || granted === requested) return true;
  if (granted.endsWith('.*')) return requested.startsWith(granted.slice(0, -1));
  return false;
}

/** Vérifie une permission (ou une liste : TOUTES requises) contre les permissions d'un rôle. */
export function hasPermission(
  rolePermissions: readonly string[],
  requested: string | readonly string[],
): boolean {
  const list = typeof requested === 'string' ? [requested] : requested;
  return list.every((req) => rolePermissions.some((g) => grants(g, req)));
}

/** Au moins une des permissions demandées. */
export function hasAnyPermission(
  rolePermissions: readonly string[],
  requested: readonly string[],
): boolean {
  return requested.some((req) => hasPermission(rolePermissions, req));
}

/* ------------------------------- Rôles par défaut ------------------------------- */

export const ROLE_CODES = ['admin', 'comptable', 'secretaire'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export interface DefaultRole {
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}

export const DEFAULT_ROLES: DefaultRole[] = [
  {
    code: 'admin',
    name: 'Administrateur',
    description: 'Accès total : utilisateurs, paramètres, sauvegardes, audit.',
    permissions: ['*'],
  },
  {
    code: 'comptable',
    name: 'Comptable',
    description:
      'Ventes, factures, paiements, achats et factures fournisseurs, paie, finances et trésorerie, rapports, prix d’achat et marges.',
    permissions: [
      'dashboard.view',
      'notifications.*',
      'clients.view',
      'clients.export',
      'leads.view',
      'quotes.*',
      'orders.*',
      'invoices.*',
      'payments.*',
      'suppliers.*',
      'purchases.*',
      'stock.view',
      'stock.export',
      'projects.view',
      'sav.view',
      'production.view',
      'machines.view',
      'hr.employees.view',
      'hr.contracts.*',
      'hr.attendance.view',
      'hr.leaves.view',
      'hr.payroll.*',
      'finance.*',
      'reports.*',
      'costs.view',
      'documents.view',
      'documents.create',
    ],
  },
  {
    code: 'secretaire',
    name: 'Secrétaire',
    description:
      'Clients et prospects, devis (sans coûts ni marges), agenda et chantiers, documents, RH administrative (dossiers, présences, congés), stock en consultation.',
    permissions: [
      'dashboard.view',
      'notifications.*',
      'clients.*',
      'leads.*',
      'quotes.view',
      'quotes.create',
      'quotes.update',
      'quotes.export',
      'orders.view',
      'projects.*',
      'sav.*',
      'documents.*',
      'hr.employees.view',
      'hr.employees.create',
      'hr.employees.update',
      'hr.attendance.*',
      'hr.leaves.*',
      'hr.safety.view',
      'hr.safety.create',
      'hr.safety.update',
      'stock.view',
    ],
  },
];

export const ROLE_LABELS: Record<RoleCode, string> = {
  admin: 'Administrateur',
  comptable: 'Comptable',
  secretaire: 'Secrétaire',
};
