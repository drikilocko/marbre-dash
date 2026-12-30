import { ArrowLeftRight, Gem, Layers, Package, Plus, QrCode, Scissors, Search } from 'lucide-react';
import { useMemo } from 'react';
import type { ModuleManifest } from '@/app/registry';
import { useList } from '@/data/hooks';
import { lowConsumables, lowMaterials } from './api/stockLogic';

/** Badge : consommables sous le seuil d'alerte. */
function useLowConsumablesBadge() {
  const q = useList('consumables');
  return useMemo(() => (q.data ? lowConsumables(q.data).length || null : null), [q.data]);
}

/** Badge : matières sous le stock minimum (m² disponibles). */
function useLowMaterialsBadge() {
  const materials = useList('materials');
  const slabs = useList('slabs', { where: { status: 'disponible' } });
  return useMemo(
    () =>
      materials.data && slabs.data ? lowMaterials(materials.data, slabs.data).length || null : null,
    [materials.data, slabs.data],
  );
}

/** A2 · Stock — Matières, blocs, tranches, chutes, consommables. */
const manifest: ModuleManifest = {
  id: 'stock',
  title: 'Stock matière',
  owner: 'A2',
  nav: [
    {
      id: 'stock.materials',
      label: 'Matières',
      path: '/stock/matieres',
      icon: Gem,
      section: 'stock',
      order: 10,
      permission: 'stock.view',
      keywords: ['marbre', 'granit', 'catalogue', 'pierre'],
      description: 'Catalogue des matières.',
      useBadge: useLowMaterialsBadge,
    },
    {
      id: 'stock.slabs',
      label: 'Blocs & tranches',
      shortLabel: 'Stock',
      path: '/stock/tranches',
      icon: Layers,
      section: 'stock',
      order: 20,
      permission: 'stock.view',
      mobileTab: 4,
      keywords: ['tranche', 'bloc', 'QR', 'chevalet', 'parc'],
      description: 'Gestion unitaire des blocs et des tranches avec QR code.',
    },
    {
      id: 'stock.offcuts',
      label: 'Chutes',
      path: '/stock/chutes',
      icon: Scissors,
      section: 'stock',
      order: 30,
      permission: 'stock.view',
      keywords: ['chute', 'reste', 'dimension'],
      description: 'Chutes réutilisables : « quelle chute fait au moins 60 × 40 ? »',
    },
    {
      id: 'stock.consumables',
      label: 'Consommables',
      path: '/stock/consommables',
      icon: Package,
      section: 'stock',
      order: 40,
      permission: 'stock.view',
      keywords: ['colle', 'mastic', 'disque', 'évier', 'seuil'],
      description: 'Colles, mastics, disques, éviers… avec seuil d’alerte.',
      useBadge: useLowConsumablesBadge,
    },
    {
      id: 'stock.movements',
      label: 'Mouvements',
      path: '/stock/mouvements',
      icon: ArrowLeftRight,
      section: 'stock',
      order: 50,
      permission: 'stock.view',
      keywords: ['inventaire', 'CMUP', 'valorisation', 'entrée', 'sortie', 'transfert'],
      description: 'Entrées, sorties, transferts, inventaires — valorisation CMUP.',
    },
  ],
  routes: [
    { path: '/stock/matieres', load: () => import('./pages/MaterialsPage') },
    { path: '/stock/matieres/:id', load: () => import('./pages/MaterialDetailPage'), title: 'Fiche matière' },
    { path: '/stock/tranches', load: () => import('./pages/SlabsPage') },
    { path: '/stock/tranches/:id', load: () => import('./pages/SlabDetailPage'), title: 'Fiche tranche' },
    { path: '/stock/chutes', load: () => import('./pages/OffcutsPage') },
    { path: '/stock/consommables', load: () => import('./pages/ConsumablesPage') },
    { path: '/stock/mouvements', load: () => import('./pages/MovementsPage') },
    {
      path: '/stock/scanner',
      load: () => import('./pages/ScannerPage'),
      permission: 'stock.view',
      title: 'Scanner',
    },
  ],
  commands: [
    {
      id: 'stock.scan',
      label: 'Scanner un QR code',
      icon: QrCode,
      path: '/stock/scanner',
      permission: 'stock.view',
      keywords: ['qr', 'scan', 'étiquette', 'douchette'],
    },
    {
      id: 'stock.new-slab',
      label: 'Nouvelle tranche',
      icon: Plus,
      path: '/stock/tranches?nouveau=1',
      permission: 'stock.create',
      keywords: ['tranche', 'entrée', 'stock'],
    },
    {
      id: 'stock.find-offcut',
      label: 'Chercher une chute',
      icon: Search,
      path: '/stock/chutes',
      permission: 'stock.view',
      keywords: ['chute', 'au moins', 'dimension', 'reste'],
    },
    {
      id: 'stock.park',
      label: 'Parc à tranches (vue par chevalet)',
      icon: Layers,
      path: '/stock/tranches?vue=parc',
      permission: 'stock.view',
      keywords: ['chevalet', 'emplacement', 'rack'],
    },
    {
      id: 'stock.inventory',
      label: 'Faire un inventaire',
      icon: ArrowLeftRight,
      path: '/stock/mouvements?vue=inventaire',
      permission: 'stock.update',
      keywords: ['inventaire', 'comptage', 'ajustement'],
    },
    {
      id: 'stock.valuation',
      label: 'Valorisation du stock (CMUP)',
      icon: Gem,
      path: '/stock/mouvements?vue=valorisation',
      permission: ['stock.view', 'costs.view'],
      keywords: ['valeur', 'cmup', 'coût'],
    },
  ],
};

export default manifest;
