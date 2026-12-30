import { FileText, PackageCheck, Plus, ShoppingBag, Truck } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';
import { todayIso } from '@/lib/format';

/** Badge : bons envoyés en attente de réception. */
function usePendingReceptionsBadge() {
  return useCount('purchase_orders', { where: { status: ['envoye', 'partiellement_recu'] } }).data || null;
}

/** Badge : factures fournisseurs échues non soldées. */
function useOverdueInvoicesBadge() {
  return (
    useCount('supplier_invoices', {
      where: { status: ['a_payer', 'partiellement_payee', 'en_retard'] },
      ranges: [{ field: 'due_date', lt: todayIso() }],
    }).data || null
  );
}

/** A2 · Achats — Fournisseurs, bons de commande, réceptions, factures fournisseurs. */
const manifest: ModuleManifest = {
  id: 'purchases',
  title: 'Achats',
  owner: 'A2',
  nav: [
    {
      id: 'purchases.suppliers',
      label: 'Fournisseurs',
      path: '/achats/fournisseurs',
      icon: Truck,
      section: 'stock',
      order: 60,
      permission: 'suppliers.view',
      keywords: ['carrière', 'importateur', 'prix'],
      description: 'Fiches, catalogues, délais, historique des prix, évaluation.',
    },
    {
      id: 'purchases.orders',
      label: 'Bons de commande',
      path: '/achats/commandes',
      icon: ShoppingBag,
      section: 'stock',
      order: 70,
      permission: 'purchases.view',
      keywords: ['achat', 'réception', 'container', 'dédouanement', 'BC'],
      description: 'Bon de commande → réception → facture fournisseur → paiement.',
      useBadge: usePendingReceptionsBadge,
    },
    {
      id: 'purchases.invoices',
      label: 'Factures fournisseurs',
      path: '/achats/factures',
      icon: FileText,
      section: 'stock',
      order: 80,
      permission: 'purchases.view',
      keywords: ['dette', 'paiement', 'échéance', 'fournisseur'],
      description: 'Échéancier et paiement des factures fournisseurs.',
      useBadge: useOverdueInvoicesBadge,
    },
  ],
  routes: [
    { path: '/achats/fournisseurs', load: () => import('./pages/SuppliersPage') },
    {
      path: '/achats/fournisseurs/:id',
      load: () => import('./pages/SupplierDetailPage'),
      title: 'Fiche fournisseur',
    },
    { path: '/achats/commandes', load: () => import('./pages/PurchaseOrdersPage') },
    {
      path: '/achats/commandes/nouveau',
      load: () => import('./pages/PurchaseOrderFormPage'),
      permission: 'purchases.create',
      title: 'Nouveau bon de commande',
    },
    {
      path: '/achats/commandes/:id',
      load: () => import('./pages/PurchaseOrderDetailPage'),
      title: 'Bon de commande',
    },
    { path: '/achats/factures', load: () => import('./pages/SupplierInvoicesPage') },
  ],
  commands: [
    {
      id: 'purchases.new-order',
      label: 'Nouveau bon de commande',
      icon: Plus,
      path: '/achats/commandes/nouveau',
      permission: 'purchases.create',
      keywords: ['achat', 'commander', 'fournisseur', 'BC'],
    },
    {
      id: 'purchases.receive',
      label: 'Réceptionner une livraison',
      icon: PackageCheck,
      path: '/achats/commandes',
      permission: 'purchases.update',
      keywords: ['réception', 'livraison', 'arrivage', 'container'],
    },
    {
      id: 'purchases.pay',
      label: 'Payer un fournisseur',
      icon: FileText,
      path: '/achats/factures',
      permission: 'purchases.update',
      keywords: ['paiement', 'dette', 'facture fournisseur'],
    },
  ],
};

export default manifest;
