import { useMemo } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { useList } from '@/data/hooks';
import { SLAB_STATUS_LABELS, type EntityOf } from '@/domain';
import { cn } from '@/lib/cn';
import { consumableLevel } from '../api/stockLogic';

type Slab = EntityOf<'slabs'>;
type Offcut = EntityOf<'offcuts'>;
type Material = EntityOf<'materials'>;

const SLAB_TONES: Record<Slab['status'], BadgeTone> = {
  disponible: 'success',
  reservee: 'gold',
  en_decoupe: 'info',
  vendue: 'neutral',
  rebut: 'danger',
};

export function SlabStatusBadge({ status }: { status: Slab['status'] }) {
  return <Badge tone={SLAB_TONES[status]}>{SLAB_STATUS_LABELS[status]}</Badge>;
}

export const OFFCUT_STATUS_LABELS: Record<Offcut['status'], string> = {
  disponible: 'Disponible',
  reservee: 'Réservée',
  utilisee: 'Utilisée',
  rebut: 'Rebut',
};
const OFFCUT_TONES: Record<Offcut['status'], BadgeTone> = {
  disponible: 'success',
  reservee: 'gold',
  utilisee: 'neutral',
  rebut: 'danger',
};
export function OffcutStatusBadge({ status }: { status: Offcut['status'] }) {
  return <Badge tone={OFFCUT_TONES[status]}>{OFFCUT_STATUS_LABELS[status]}</Badge>;
}

export function ConsumableLevelBadge({
  item,
}: {
  item: Pick<EntityOf<'consumables'>, 'quantity' | 'alert_threshold'>;
}) {
  const level = consumableLevel(item);
  if (level === 'rupture') return <Badge tone="danger">Rupture</Badge>;
  if (level === 'alerte') return <Badge tone="warning">Sous le seuil</Badge>;
  return <Badge tone="success">OK</Badge>;
}

export const BLOCK_STATUS_LABELS: Record<EntityOf<'blocks'>['status'], string> = {
  en_stock: 'En stock',
  en_debitage: 'En débitage',
  debite: 'Débité',
};

export const LOCATION_TYPE_LABELS: Record<EntityOf<'warehouses_locations'>['type'], string> = {
  chevalet: 'Chevalet',
  rack: 'Rack',
  zone: 'Zone',
  depot: 'Dépôt',
};

export const MOVEMENT_TYPE_LABELS: Record<EntityOf<'stock_movements'>['type'], string> = {
  entree: 'Entrée',
  sortie: 'Sortie',
  transfert: 'Transfert',
  ajustement: 'Ajustement',
};
export const MOVEMENT_TONES: Record<EntityOf<'stock_movements'>['type'], BadgeTone> = {
  entree: 'success',
  sortie: 'danger',
  transfert: 'info',
  ajustement: 'warning',
};

export const CONSUMABLE_CATEGORY_LABELS: Record<EntityOf<'consumables'>['category'], string> = {
  colle: 'Colle',
  mastic: 'Mastic',
  resine: 'Résine',
  fixation: 'Fixation',
  evier: 'Évier',
  vasque: 'Vasque',
  disque: 'Disque',
  meule: 'Meule',
  abrasif: 'Abrasif',
  epi: 'EPI',
  autre: 'Autre',
};

/** Teinte du design system par famille (aucune couleur codée en dur). */
const FAMILY_SURFACE: Record<Material['family'], string> = {
  marbre: 'bg-carrare text-muted-foreground',
  granit: 'bg-surface text-carrare',
  travertin: 'bg-primary/40 text-background',
  onyx: 'bg-warning/45 text-background',
  quartz: 'bg-info/25 text-carrare',
  ceramique: 'bg-muted text-foreground',
  pierre_locale: 'bg-chart-3/40 text-background',
};

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Vignette de la matière : photo si disponible, sinon un veinage généré (déterministe). */
export function MaterialSwatch({
  material,
  className,
}: {
  material: Pick<Material, 'name' | 'family' | 'photo_url'>;
  className?: string;
}) {
  const veins = useMemo(() => {
    const h = hash(material.name);
    return Array.from({ length: 4 }, (_, i) => {
      const y0 = ((h >> (i * 3)) % 80) + 10;
      const y1 = ((h >> (i * 5 + 1)) % 80) + 10;
      const c = ((h >> (i * 2 + 2)) % 60) + 20;
      return `M-5,${y0} C30,${c} 70,${100 - c} 105,${y1}`;
    });
  }, [material.name]);
  if (material.photo_url)
    return (
      <img
        src={material.photo_url}
        alt={material.name}
        className={cn('h-full w-full object-cover', className)}
        loading="lazy"
      />
    );
  return (
    <div
      className={cn('relative h-full w-full overflow-hidden', FAMILY_SURFACE[material.family], className)}
      aria-hidden
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full opacity-60">
        {veins.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="currentColor"
            strokeWidth={i === 0 ? 1.4 : 0.6}
            opacity={i === 0 ? 0.9 : 0.5}
          />
        ))}
      </svg>
    </div>
  );
}

/** Tables de correspondance id → libellé utilisées par tous les écrans du stock. */
export function useStockLookups() {
  const materials = useList('materials', { orderBy: { field: 'name' } });
  const locations = useList('warehouses_locations', { orderBy: { field: 'code' } });
  const projects = useList('projects', {
    where: { status: ['a_planifier', 'mesures', 'en_production', 'pret_pose', 'en_pose'] },
    orderBy: { field: 'code', direction: 'desc' },
  });
  return useMemo(() => {
    const materialById = new Map((materials.data ?? []).map((m) => [m.id, m]));
    const locationById = new Map((locations.data ?? []).map((l) => [l.id, l]));
    const projectById = new Map((projects.data ?? []).map((p) => [p.id, p]));
    return {
      materials: materials.data ?? [],
      locations: locations.data ?? [],
      projects: projects.data ?? [],
      materialById,
      locationById,
      projectById,
      materialName: (id: string | null | undefined) =>
        (id && materialById.get(id)?.name) || '—',
      locationCode: (id: string | null | undefined) =>
        (id && locationById.get(id)?.code) || '—',
      projectLabel: (id: string | null | undefined) => {
        const p = id ? projectById.get(id) : undefined;
        return p ? `${p.code} · ${p.name}` : id ? 'Projet' : '—';
      },
      loading: materials.isPending || locations.isPending,
    };
  }, [materials.data, locations.data, projects.data, materials.isPending, locations.isPending]);
}
