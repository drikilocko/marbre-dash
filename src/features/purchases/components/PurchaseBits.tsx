import { Star } from 'lucide-react';
import { useMemo } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { cn } from '@/lib/cn';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type SupplierInvoice = EntityOf<'supplier_invoices'>;

export const PO_STATUS_LABELS: Record<PurchaseOrder['status'], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  partiellement_recu: 'Reçu en partie',
  recu: 'Reçu',
  annule: 'Annulé',
};
const PO_TONES: Record<PurchaseOrder['status'], BadgeTone> = {
  brouillon: 'neutral',
  envoye: 'info',
  partiellement_recu: 'warning',
  recu: 'success',
  annule: 'danger',
};
export function PoStatusBadge({ status }: { status: PurchaseOrder['status'] }) {
  return <Badge tone={PO_TONES[status]}>{PO_STATUS_LABELS[status]}</Badge>;
}

export const CUSTOMS_LABELS: Record<PurchaseOrder['customs_status'], string> = {
  non_applicable: 'Achat local',
  en_transit: 'En transit',
  au_port: 'Au port de Lomé',
  dedouane: 'Dédouané',
};

export const INVOICE_STATUS_LABELS: Record<SupplierInvoice['status'], string> = {
  a_payer: 'À payer',
  partiellement_payee: 'Payée en partie',
  payee: 'Payée',
  en_retard: 'En retard',
};
const INVOICE_TONES: Record<SupplierInvoice['status'], BadgeTone> = {
  a_payer: 'info',
  partiellement_payee: 'warning',
  payee: 'success',
  en_retard: 'danger',
};
export function InvoiceStatusBadge({ status }: { status: SupplierInvoice['status'] }) {
  return <Badge tone={INVOICE_TONES[status]}>{INVOICE_STATUS_LABELS[status]}</Badge>;
}

/** Note fournisseur 1 à 5 ; cliquable si `onChange`. */
export function Rating({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange?: (v: number) => void;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center', className)} aria-label={`Note ${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = (
          <Star
            className={cn('h-4 w-4', n <= value ? 'fill-primary text-primary' : 'text-muted-foreground')}
          />
        );
        return onChange ? (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className="inline-flex h-11 w-9 items-center justify-center md:h-8 md:w-7"
            aria-label={`Noter ${n} sur 5`}
          >
            {icon}
          </button>
        ) : (
          <span key={n}>{icon}</span>
        );
      })}
    </span>
  );
}

export function usePurchaseLookups() {
  const suppliers = useList('suppliers', { orderBy: { field: 'name' } });
  const materials = useList('materials', { orderBy: { field: 'name' } });
  const consumables = useList('consumables', { orderBy: { field: 'name' } });
  const locations = useList('warehouses_locations', { orderBy: { field: 'code' } });
  return useMemo(() => {
    const supplierById = new Map((suppliers.data ?? []).map((s) => [s.id, s]));
    const materialById = new Map((materials.data ?? []).map((m) => [m.id, m]));
    return {
      suppliers: suppliers.data ?? [],
      materials: materials.data ?? [],
      consumables: consumables.data ?? [],
      locations: locations.data ?? [],
      supplierById,
      materialById,
      supplierName: (id: string | null | undefined) => (id && supplierById.get(id)?.name) || '—',
    };
  }, [suppliers.data, materials.data, consumables.data, locations.data]);
}
