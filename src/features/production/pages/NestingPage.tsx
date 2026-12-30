import { Grid3x3, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, notify, PageHeader, StatCard, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useEntity, useList } from '@/data/hooks';
import { cn } from '@/lib/cn';
import { formatDimensions, formatM2, formatPercent } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { nestPieces, type Piece, type SlabLayout } from '../api/productionLogic';
import { useProductionActions } from '../api/useProductionActions';
import { NumberField, SelectField } from '../components/fields';

const newPiece = (n: number): Piece => ({
  id: crypto.randomUUID(),
  label: `Pièce ${n}`,
  length_mm: 1200,
  width_mm: 600,
  quantity: 1,
  rotatable: true,
});

/** Plan de découpe : affecter les pièces aux tranches, rendement matière et chutes réutilisables. */
export default function NestingPage() {
  const [params] = useSearchParams();
  const ofId = params.get('of');
  const wo = useEntity('work_orders', ofId);
  const projectId = wo.data?.project_id ?? null;
  const materials = useList('materials', { where: { is_active: true }, orderBy: { field: 'name' } });
  const slabs = useList('slabs', { where: { status: ['disponible', 'reservee'] }, orderBy: { field: 'area_m2' } });
  const locations = useList('warehouses_locations', { where: { type: 'rack' } });
  const { run } = useProductionActions();
  const confirm = useConfirm();
  const expert = useUiStore((s) => s.expertMode);
  const [pieces, setPieces] = useState<Piece[]>([newPiece(1)]);
  const [materialId, setMaterialId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [kerf, setKerf] = useState<number | null>(4);
  const [rack, setRack] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Pré-sélection : tranches réservées pour le projet de l'OF, sinon matière la plus fournie.
  useEffect(() => {
    if (!slabs.data || materialId) return;
    const reserved = projectId ? slabs.data.filter((s) => s.reserved_project_id === projectId) : [];
    if (reserved.length) {
      setMaterialId(reserved[0]!.material_id);
      setSelected(new Set(reserved.filter((s) => s.material_id === reserved[0]!.material_id).map((s) => s.id)));
      return;
    }
    const count = new Map<string, number>();
    for (const s of slabs.data) if (s.status === 'disponible') count.set(s.material_id, (count.get(s.material_id) ?? 0) + 1);
    const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (best) setMaterialId(best);
  }, [slabs.data, projectId, materialId]);

  const candidates = useMemo(
    () =>
      (slabs.data ?? []).filter(
        (s) =>
          s.material_id === materialId &&
          (s.status === 'disponible' || (projectId && s.reserved_project_id === projectId)),
      ),
    [slabs.data, materialId, projectId],
  );

  // Sans sélection manuelle : les 3 plus petites tranches disponibles (on garde les grandes).
  const chosen = useMemo(() => {
    const manual = candidates.filter((s) => selected.has(s.id));
    return manual.length ? manual : candidates.slice(0, 3);
  }, [candidates, selected]);

  const result = useMemo(
    () =>
      nestPieces(
        pieces.filter((p) => p.length_mm > 0 && p.width_mm > 0 && p.quantity > 0),
        chosen.map((s) => ({ id: s.id, code: s.code, length_mm: s.length_mm, width_mm: s.width_mm })),
        { kerf: kerf ?? 0 },
      ),
    [pieces, chosen, kerf],
  );

  const patch = (id: string, p: Partial<Piece>) => setPieces((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s.size ? s : chosen.map((c) => c.id));
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const validate = async () => {
    if (!result.layouts.length) return;
    if (
      result.unplaced.length &&
      !(await confirm({
        title: `${result.unplaced.length} pièce(s) ne rentrent pas`,
        description: 'Valider quand même le plan pour les pièces placées ?',
      }))
    )
      return;
    setSaving(true);
    try {
      const r = await run((a) => a.applyNesting(result, { projectId, locationId: rack }));
      notify.success(
        'Plan de découpe validé',
        `${r.slabs} tranche(s) en découpe · ${r.offcuts.length} chute(s) créée(s).`,
      );
      setSelected(new Set());
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Calepinage"
        description={
          wo.data ? `Plan de découpe de l'${wo.data.number}` : 'Plan de découpe : placez les pièces, calculez le rendement.'
        }
        icon={Grid3x3}
        primaryAction={{
          label: 'Valider le plan de découpe',
          icon: Grid3x3,
          permission: ['production.update', 'stock.update'],
          loading: saving,
          onClick: () => void validate(),
        }}
      />
      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Pièces à découper</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {pieces.map((p) => (
                <div key={p.id} className="grid grid-cols-[1fr_84px_84px_60px_44px] items-center gap-2">
                  <Input aria-label="Désignation" value={p.label} onChange={(e) => patch(p.id, { label: e.target.value })} />
                  <Input aria-label="Longueur (mm)" type="number" inputMode="numeric" value={p.length_mm || ''} onChange={(e) => patch(p.id, { length_mm: Number(e.target.value) })} />
                  <Input aria-label="Largeur (mm)" type="number" inputMode="numeric" value={p.width_mm || ''} onChange={(e) => patch(p.id, { width_mm: Number(e.target.value) })} />
                  <Input aria-label="Quantité" type="number" inputMode="numeric" value={p.quantity || ''} onChange={(e) => patch(p.id, { quantity: Number(e.target.value) })} />
                  <Button variant="ghost" size="icon" aria-label="Retirer" onClick={() => setPieces((ps) => ps.filter((x) => x.id !== p.id))}>
                    <Trash2 />
                  </Button>
                  {expert && (
                    <label className="col-span-5 inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch checked={p.rotatable !== false} onCheckedChange={(v) => patch(p.id, { rotatable: v })} aria-label="Rotation autorisée" />
                      Rotation autorisée (décocher pour suivre le veinage)
                    </label>
                  )}
                </div>
              ))}
              <p className="text-xs text-muted-foreground">Longueur × largeur en mm, puis quantité.</p>
              <Button variant="outline" onClick={() => setPieces((ps) => [...ps, newPiece(ps.length + 1)])}>
                <Plus /> Ajouter une pièce
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Tranches</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <SelectField
                label="Matière"
                value={materialId}
                onChange={(v) => {
                  setMaterialId(v);
                  setSelected(new Set());
                }}
                options={(materials.data ?? []).map((m) => ({ value: m.id, label: m.name }))}
              />
              {candidates.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune tranche disponible pour cette matière.</p>
              ) : (
                <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-1">
                  {candidates.map((s) => (
                    <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border/70 px-3 text-sm">
                      <Checkbox checked={chosen.some((c) => c.id === s.id)} onCheckedChange={() => toggle(s.id)} />
                      <span className="num font-medium">{s.code}</span>
                      <span className="num text-xs text-muted-foreground">{formatDimensions(s.length_mm, s.width_mm, s.thickness_mm)}</span>
                      {s.reserved_project_id && <span className="ml-auto text-xs text-primary-ink">réservée</span>}
                    </label>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Trait de scie" unit="mm" value={kerf} onChange={setKerf} />
                <SelectField
                  label="Rack des chutes"
                  allowNone
                  value={rack}
                  onChange={setRack}
                  options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.code }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Rendement matière" value={formatPercent(result.yieldPercent, 1)} />
            <StatCard label="Chutes réutilisables" value={formatM2(result.offcutsAreaM2)} />
            <StatCard label="Perte" value={formatPercent(result.wastePercent, 1)} higherIsBetter={false} />
            <StatCard label="Tranches entamées" value={`${result.layouts.length} / ${chosen.length}`} hint={formatM2(result.slabsAreaM2)} />
          </div>
          {result.unplaced.length > 0 && (
            <Card className="border-warning/40 p-4 text-sm">
              <p className="font-medium text-warning">{result.unplaced.length} pièce(s) non placée(s)</p>
              <p className="text-muted-foreground">
                {result.unplaced.map((u) => `${u.label} (${formatDimensions(u.length_mm, u.width_mm)})`).join(' · ')} — ajoutez une tranche.
              </p>
            </Card>
          )}
          {result.layouts.length === 0 ? (
            <EmptyState icon={Grid3x3} title="Aucune pièce placée" description="Saisissez des pièces et choisissez une matière." />
          ) : (
            result.layouts.map((l) => <LayoutView key={l.slab.id} layout={l} />)
          )}
        </div>
      </div>
    </div>
  );
}

function LayoutView({ layout }: { layout: SlabLayout }) {
  const { slab } = layout;
  return (
    <Card className="p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="num font-display font-semibold">{slab.code}</p>
        <p className="num text-xs text-muted-foreground">
          {formatDimensions(slab.length_mm, slab.width_mm)} · {layout.placements.length} pièce(s) · rendement{' '}
          {formatPercent(layout.yieldPercent, 1)}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${slab.length_mm} ${slab.width_mm}`}
        className="w-full rounded-control"
        role="img"
        aria-label={`Plan de découpe de ${slab.code}`}
      >
        <rect width={slab.length_mm} height={slab.width_mm} className="fill-muted stroke-border" strokeWidth={6} />
        {layout.offcuts.map((o, i) => (
          <rect
            key={`o${i}`}
            x={o.x}
            y={o.y}
            width={o.w}
            height={o.h}
            className="fill-success/10 stroke-success"
            strokeWidth={6}
            strokeDasharray="30 20"
          />
        ))}
        {layout.placements.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} className="fill-primary/50 stroke-primary" strokeWidth={6} />
            <text
              x={p.x + p.w / 2}
              y={p.y + p.h / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              className={cn('fill-foreground font-sans')}
              fontSize={Math.max(40, Math.min(110, p.h / 4, p.w / 8))}
            >
              {p.label} · {p.w}×{p.h}
            </text>
          </g>
        ))}
      </svg>
      {layout.offcuts.length > 0 && (
        <p className="num mt-2 text-xs text-success">
          Chutes : {layout.offcuts.map((o) => formatDimensions(Math.max(o.w, o.h), Math.min(o.w, o.h))).join(' · ')}
        </p>
      )}
    </Card>
  );
}
