import { BookOpenCheck, CreditCard, Landmark, Plus, Receipt, Scale, TrendingUp } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';

/** A4 · Finances — Trésorerie, dépenses, prévisions, résultat, export SYSCOHADA. */
const manifest: ModuleManifest = {
  id: 'finance',
  title: 'Finances & trésorerie',
  owner: 'A4',
  nav: [
    {
      id: 'finance.treasury',
      label: 'Trésorerie',
      path: '/finances/tresorerie',
      icon: Landmark,
      section: 'finance',
      order: 10,
      permission: 'finance.view',
      keywords: ['caisse', 'banque', 'rapprochement', 'mobile money', 'mouvement'],
      description: 'Comptes de caisse, banque et Mobile Money, rapprochement.',
    },
    {
      id: 'finance.expenses',
      label: 'Dépenses',
      path: '/finances/depenses',
      icon: CreditCard,
      section: 'finance',
      order: 20,
      permission: 'finance.view',
      keywords: ['CEET', 'carburant', 'loyer', 'justificatif'],
    },
    {
      id: 'finance.forecast',
      label: 'Prévisions 90 jours',
      path: '/finances/previsions',
      icon: TrendingUp,
      section: 'finance',
      order: 30,
      permission: 'finance.view',
      keywords: ['échéancier', 'trésorerie prévisionnelle'],
    },
    {
      id: 'finance.pnl',
      label: 'Compte de résultat',
      path: '/finances/resultat',
      icon: Scale,
      section: 'finance',
      order: 40,
      permission: ['finance.view', 'costs.view'],
      keywords: ['marge', 'matière', 'client', 'résultat'],
    },
    {
      id: 'finance.export',
      label: 'Export comptable',
      path: '/finances/export',
      icon: BookOpenCheck,
      section: 'finance',
      order: 50,
      permission: ['finance.view', 'finance.export'],
      keywords: ['SYSCOHADA', 'OHADA', 'comptable', 'CSV', 'journal'],
    },
  ],
  routes: [
    { path: '/finances/tresorerie', load: () => import('./pages/TreasuryPage') },
    { path: '/finances/depenses', load: () => import('./pages/ExpensesPage') },
    { path: '/finances/previsions', load: () => import('./pages/ForecastPage') },
    { path: '/finances/resultat', load: () => import('./pages/PnlPage') },
    { path: '/finances/export', load: () => import('./pages/AccountingExportPage') },
  ],
  commands: [
    { id: 'finance.new-expense', label: 'Nouvelle dépense', icon: Receipt, path: '/finances/depenses?nouveau=1', permission: 'finance.create', keywords: ['carburant', 'CEET'] },
    { id: 'finance.new-transaction', label: 'Nouveau mouvement de trésorerie', icon: Plus, path: '/finances/tresorerie?nouveau=1', permission: 'finance.create', keywords: ['caisse', 'banque'] },
    { id: 'finance.export-syscohada', label: 'Export comptable SYSCOHADA', icon: BookOpenCheck, path: '/finances/export', permission: 'finance.export' },
  ],
};

export default manifest;
