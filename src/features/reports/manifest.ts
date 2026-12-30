import { ChartColumn, ChartPie, Hourglass } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';

/** A4 · Rapports & analyses. */
const manifest: ModuleManifest = {
  id: 'reports',
  title: 'Rapports & analyses',
  owner: 'A4',
  nav: [
    {
      id: 'reports.library',
      label: 'Rapports',
      path: '/rapports',
      icon: ChartColumn,
      section: 'analysis',
      order: 10,
      permission: 'reports.view',
      keywords: ['export', 'excel', 'imprimer', 'ventes', 'créances', 'présences'],
      description: 'Bibliothèque de rapports filtrables, export Excel et impression.',
    },
    {
      id: 'reports.analytics',
      label: 'Analyses',
      path: '/analyses',
      icon: ChartPie,
      section: 'analysis',
      order: 20,
      permission: 'reports.view',
      keywords: ['rendement', 'chute', 'productivité', 'absentéisme', 'transformation', 'top clients'],
    },
  ],
  routes: [
    { path: '/rapports', load: () => import('./pages/ReportsPage') },
    { path: '/analyses', load: () => import('./pages/AnalyticsPage') },
  ],
  commands: [
    { id: 'reports.receivables', label: 'Rapport des créances clients', icon: Hourglass, path: '/rapports?rapport=creances', permission: ['reports.view', 'invoices.view'], keywords: ['impayés', 'balance âgée'] },
  ],
};

export default manifest;
