import { BellRing, ClipboardList, FileText, Plus, Receipt, Wallet } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';
import { todayIso } from '@/lib/format';

/** Factures échues non soldées (statut « en retard » ou échéance dépassée). */
function useLateInvoices() {
  return useCount('invoices', {
    where: { status: ['emise', 'partiellement_payee', 'en_retard'] },
    ranges: [{ field: 'due_date', lt: todayIso() }],
  }).data;
}

/** A1 · Commercial — Devis → commandes → factures → encaissements. */
const manifest: ModuleManifest = {
  id: 'sales',
  title: 'Ventes',
  owner: 'A1',
  nav: [
    {
      id: 'sales.quotes',
      label: 'Devis',
      path: '/devis',
      icon: FileText,
      section: 'commercial',
      order: 30,
      permission: 'quotes.view',
      keywords: ['devis', 'configurateur', 'chiffrage'],
      useBadge: () => useCount('quotes', { where: { status: 'envoye' } }).data,
      description: 'Configurateur de devis métier.',
      planned: [
        'Matière, épaisseur, finition, m² et ml automatiques, chants, découpes, pose, transport',
        'Coût de revient et marge en direct (rôles autorisés)',
        'Versions, duplication, conversion en commande en un clic',
      ],
    },
    {
      id: 'sales.orders',
      label: 'Commandes',
      path: '/commandes',
      icon: ClipboardList,
      section: 'commercial',
      order: 40,
      permission: 'orders.view',
      description: 'Commandes clients et acomptes.',
    },
    {
      id: 'sales.invoices',
      label: 'Factures',
      path: '/factures',
      icon: Receipt,
      section: 'commercial',
      order: 50,
      permission: 'invoices.view',
      keywords: ['facture', 'avoir', 'impayé', 'relance'],
      useBadge: useLateInvoices,
      description: 'Factures d’acompte, de situation, finales et avoirs.',
      planned: [
        'Numérotation légale continue, mentions obligatoires',
        'PDF à l’en-tête Artech',
        'Relances automatiques graduées',
      ],
    },
    {
      id: 'sales.payments',
      label: 'Encaissements',
      path: '/encaissements',
      icon: Wallet,
      section: 'commercial',
      order: 60,
      permission: 'payments.view',
      keywords: ['paiement', 'chèque', 'mobile money', 'espèces'],
      description: 'Encaissements multiples et suivi des impayés.',
    },
  ],
  routes: [
    { path: '/devis', load: () => import('./pages/QuotesPage') },
    {
      path: '/devis/nouveau',
      load: () => import('./pages/QuoteConfiguratorPage'),
      permission: 'quotes.create',
      title: 'Nouveau devis',
    },
    { path: '/devis/:id', load: () => import('./pages/QuoteDetailPage'), title: 'Devis' },
    { path: '/commandes', load: () => import('./pages/OrdersPage') },
    { path: '/commandes/:id', load: () => import('./pages/OrderDetailPage'), title: 'Commande' },
    { path: '/factures', load: () => import('./pages/InvoicesPage') },
    { path: '/factures/:id', load: () => import('./pages/InvoiceDetailPage'), title: 'Facture' },
    { path: '/encaissements', load: () => import('./pages/PaymentsPage') },
  ],
  commands: [
    {
      id: 'sales.new-quote',
      label: 'Nouveau devis',
      icon: Plus,
      path: '/devis/nouveau',
      permission: 'quotes.create',
      keywords: ['créer', 'chiffrer', 'configurateur'],
    },
    {
      id: 'sales.payment',
      label: 'Encaisser un paiement',
      icon: Wallet,
      path: '/encaissements',
      permission: 'payments.create',
      keywords: ['paiement', 'espèces', 't-money', 'flooz', 'chèque', 'virement'],
    },
    {
      id: 'sales.late-invoices',
      label: 'Factures en retard / relances',
      icon: BellRing,
      path: '/factures',
      permission: 'invoices.view',
      keywords: ['impayé', 'relance', 'retard', 'recouvrement'],
    },
    {
      id: 'sales.invoice-order',
      label: 'Facturer une commande',
      icon: Receipt,
      path: '/commandes',
      permission: 'invoices.create',
      keywords: ['acompte', 'situation', 'facture finale'],
    },
  ],
};

export default manifest;
