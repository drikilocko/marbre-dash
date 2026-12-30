import { createColumnHelper } from '@tanstack/react-table';
import { Plus, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable, EmptyState, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import type { EntityOf } from '@/domain';
import { Rating } from '../components/PurchaseBits';
import { SupplierFormDialog } from '../components/SupplierFormDialog';

type Supplier = EntityOf<'suppliers'>;
const col = createColumnHelper<Supplier>();

export default function SuppliersPage() {
  const navigate = useNavigate();
  const suppliers = useList('suppliers', { orderBy: { field: 'name' } });
  const [open, setOpen] = useState(false);

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Fournisseur',
        cell: (c) => (
          <span>
            <span className="font-medium">{c.getValue()}</span>
            <span className="ml-2 text-xs text-muted-foreground">{c.row.original.code}</span>
          </span>
        ),
        meta: { mobile: 'primary' },
      }),
      col.accessor((s) => [s.city, s.country].filter(Boolean).join(', '), {
        id: 'place',
        header: 'Pays',
        cell: (c) => (
          <span className="inline-flex items-center gap-2">
            {c.getValue()}
            {c.row.original.country !== 'Togo' && <Badge tone="info">Import</Badge>}
          </span>
        ),
        meta: { mobile: 'secondary' },
      }),
      col.accessor('contact_name', { header: 'Contact', cell: (c) => c.getValue() ?? '—', meta: { mobile: 'hidden' } }),
      col.accessor('phone', { header: 'Téléphone', cell: (c) => c.getValue() ?? '—', meta: { mobile: 'hidden' } }),
      col.accessor('lead_time_days', {
        header: 'Délai',
        cell: (c) => `${c.getValue()} j`,
        meta: { align: 'right', mobile: 'hidden' },
      }),
      col.accessor('rating', {
        header: 'Note',
        cell: (c) => <Rating value={c.getValue()} />,
        meta: { mobile: 'trailing' },
      }),
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Fournisseurs"
        description="Carrières, importateurs et fournisseurs de consommables."
        icon={Truck}
        primaryAction={{
          label: 'Nouveau fournisseur',
          icon: Plus,
          permission: 'suppliers.create',
          onClick: () => setOpen(true),
        }}
      />
      <DataTable
        data={suppliers.data}
        columns={columns}
        loading={suppliers.isPending}
        error={suppliers.error}
        onRetry={() => void suppliers.refetch()}
        onRowClick={(s) => navigate(`/achats/fournisseurs/${s.id}`)}
        searchable
        exportFileName="fournisseurs"
        emptyState={<EmptyState icon={Truck} title="Aucun fournisseur" description="Ajoutez votre premier fournisseur." />}
      />
      <SupplierFormDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
