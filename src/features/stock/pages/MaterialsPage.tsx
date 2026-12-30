import { Gem, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Can } from '@/auth';
import { EmptyState, PageHeader, QueryState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useList } from '@/data/hooks';
import { normalizeText } from '@/data/shared';
import { MATERIAL_FAMILIES, MATERIAL_FAMILY_LABELS, type EntityOf } from '@/domain';
import { formatM2, formatMoney } from '@/lib/format';
import { availableAreaByMaterial } from '../api/stockLogic';
import { Chips } from '../components/fields';
import { MaterialFormDialog } from '../components/MaterialFormDialog';
import { MaterialSwatch } from '../components/StockBits';

type Family = EntityOf<'materials'>['family'] | 'all';

export default function MaterialsPage() {
  const navigate = useNavigate();
  const materials = useList('materials', { orderBy: { field: 'name' } });
  const slabs = useList('slabs', { where: { status: 'disponible' } });
  const [family, setFamily] = useState<Family>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);

  const available = useMemo(() => availableAreaByMaterial(slabs.data ?? []), [slabs.data]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const m of materials.data ?? []) c[m.family] = (c[m.family] ?? 0) + 1;
    return c;
  }, [materials.data]);

  const filtered = useMemo(() => {
    const needle = normalizeText(q.trim());
    return (materials.data ?? []).filter(
      (m) =>
        (family === 'all' || m.family === family) &&
        (!needle || normalizeText(`${m.name} ${m.code} ${m.origin}`).includes(needle)),
    );
  }, [materials.data, family, q]);

  return (
    <div>
      <PageHeader
        title="Matières"
        description="Catalogue des pierres : prix au m², stock disponible, épaisseurs."
        icon={Gem}
        primaryAction={{
          label: 'Nouvelle matière',
          icon: Plus,
          permission: 'stock.create',
          onClick: () => setOpen(true),
        }}
      />
      <div className="mb-4 flex flex-col gap-3">
        <Input
          icon={Search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher : Calacatta, Nero, Italie…"
          aria-label="Rechercher une matière"
          className="md:max-w-md"
        />
        <Chips<Family>
          ariaLabel="Famille"
          value={family}
          onChange={setFamily}
          options={[
            { value: 'all', label: 'Toutes', count: materials.data?.length },
            ...MATERIAL_FAMILIES.filter((f) => counts[f]).map((f) => ({
              value: f,
              label: MATERIAL_FAMILY_LABELS[f],
              count: counts[f],
            })),
          ]}
        />
      </div>
      <QueryState
        query={materials}
        empty={
          <EmptyState
            icon={Gem}
            title="Aucune matière"
            description="Ajoutez votre première pierre au catalogue."
          />
        }
      >
        {() =>
          filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Aucun résultat"
              description="Essayez un autre nom ou une autre famille."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {filtered.map((m) => {
                const area = available.get(m.id) ?? 0;
                const low = m.min_stock_m2 > 0 && area < m.min_stock_m2;
                return (
                  <Card
                    key={m.id}
                    interactive
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/stock/matieres/${m.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/stock/matieres/${m.id}`)}
                    className="flex cursor-pointer flex-col overflow-hidden"
                  >
                    <div className="relative h-28 md:h-36">
                      <MaterialSwatch material={m} />
                      {low && (
                        <Badge tone="warning" className="absolute left-2 top-2">
                          Stock bas
                        </Badge>
                      )}
                      {!m.is_active && (
                        <Badge className="absolute right-2 top-2">Inactive</Badge>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-3">
                      <p className="truncate font-display font-semibold">{m.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {MATERIAL_FAMILY_LABELS[m.family]} · {m.origin}
                      </p>
                      <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                        <span className="num text-sm font-medium text-primary-ink">
                          {formatM2(area, 1)}
                        </span>
                        <span className="num text-xs text-muted-foreground">
                          {formatMoney(m.sale_price_m2, { compact: true })}/m²
                        </span>
                      </div>
                      <Can I="costs.view">
                        <p className="num text-[11px] text-muted-foreground">
                          CMUP {formatMoney(m.cmup_m2, { compact: true })}/m²
                        </p>
                      </Can>
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        }
      </QueryState>
      <MaterialFormDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
