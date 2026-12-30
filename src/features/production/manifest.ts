import { Cog, Factory, Grid3x3, Plus, Timer, TriangleAlert, Wrench } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';
import { todayIso } from '@/lib/format';

/** Badge : OF en retard (fin prévue dépassée, non terminés). */
function useLateWorkOrdersBadge() {
  return (
    useCount('work_orders', {
      where: { status: ['planifie', 'en_cours', 'en_pause'] },
      ranges: [{ field: 'planned_end', lt: todayIso() }],
    }).data || null
  );
}

/** Badge : machines dont la maintenance est échue. */
function useMaintenanceDueBadge() {
  return (
    useCount('machines', { ranges: [{ field: 'next_maintenance_date', lte: todayIso() }] }).data ||
    null
  );
}

/** A2 · Production — Atelier et machines. */
const manifest: ModuleManifest = {
  id: 'production',
  title: 'Production atelier',
  owner: 'A2',
  nav: [
    {
      id: 'production.workshop',
      label: 'Atelier',
      path: '/atelier',
      icon: Factory,
      section: 'production',
      order: 30,
      permission: 'production.view',
      keywords: ['ordre de fabrication', 'OF', 'kanban', 'découpe', 'file machine'],
      description: 'Ordres de fabrication et file d’attente par machine.',
      useBadge: useLateWorkOrdersBadge,
    },
    {
      id: 'production.timeclock',
      label: 'Pointage atelier',
      shortLabel: 'Pointer',
      path: '/atelier/pointage',
      icon: Timer,
      section: 'production',
      order: 32,
      permission: 'production.view',
      keywords: ['pointer', 'temps', 'chrono', 'démarrer', 'opérateur', 'tablette'],
      description: 'Démarrer / Pause / Terminer une opération.',
    },
    {
      id: 'production.nesting',
      label: 'Calepinage',
      path: '/atelier/calepinage',
      icon: Grid3x3,
      section: 'production',
      order: 34,
      permission: 'production.view',
      keywords: ['plan de découpe', 'rendement', 'chute', 'nesting'],
      description: 'Plan de découpe et rendement matière.',
    },
    {
      id: 'production.nc',
      label: 'Non-conformités',
      path: '/atelier/non-conformites',
      icon: TriangleAlert,
      section: 'production',
      order: 36,
      permission: 'production.view',
      keywords: ['casse', 'défaut', 'qualité', 'rebut'],
      description: 'Non-conformités et casse, avec leur coût.',
    },
    {
      id: 'production.machines',
      label: 'Machines',
      path: '/machines',
      icon: Cog,
      section: 'production',
      order: 40,
      permission: 'machines.view',
      keywords: ['maintenance', 'panne', 'pont-scie', 'CNC', 'polisseuse'],
      description: 'Fiches machines, maintenance préventive, pannes.',
      useBadge: useMaintenanceDueBadge,
    },
  ],
  routes: [
    { path: '/atelier', load: () => import('./pages/WorkshopPage') },
    {
      path: '/atelier/of/nouveau',
      load: () => import('./pages/WorkOrderFormPage'),
      permission: 'production.create',
      title: 'Nouvel ordre de fabrication',
    },
    { path: '/atelier/of/:id', load: () => import('./pages/WorkOrderDetailPage'), title: 'Ordre de fabrication' },
    { path: '/atelier/pointage', load: () => import('./pages/TimeClockPage') },
    { path: '/atelier/calepinage', load: () => import('./pages/NestingPage') },
    { path: '/atelier/non-conformites', load: () => import('./pages/NonConformitiesPage') },
    { path: '/machines', load: () => import('./pages/MachinesPage') },
    { path: '/machines/:id', load: () => import('./pages/MachineDetailPage'), title: 'Fiche machine' },
  ],
  commands: [
    {
      id: 'production.new-wo',
      label: 'Nouvel ordre de fabrication',
      icon: Plus,
      path: '/atelier/of/nouveau',
      permission: 'production.create',
      keywords: ['OF', 'fabrication', 'commande'],
    },
    {
      id: 'production.clock',
      label: 'Pointer une opération',
      icon: Timer,
      path: '/atelier/pointage',
      permission: 'production.view',
      keywords: ['pointer', 'démarrer', 'pause', 'terminer'],
    },
    {
      id: 'production.nesting',
      label: 'Calepinage / plan de découpe',
      icon: Grid3x3,
      path: '/atelier/calepinage',
      permission: 'production.view',
      keywords: ['découpe', 'rendement', 'chute'],
    },
    {
      id: 'production.machine-queue',
      label: 'File d’attente par machine',
      icon: Factory,
      path: '/atelier?vue=machines',
      permission: 'production.view',
      keywords: ['machine', 'charge', 'file'],
    },
    {
      id: 'production.breakdown',
      label: 'Signaler une panne machine',
      icon: Wrench,
      path: '/machines',
      permission: 'machines.create',
      keywords: ['panne', 'maintenance', 'réparation'],
    },
  ],
};

export default manifest;
