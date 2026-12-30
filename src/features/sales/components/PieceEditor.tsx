import { ChevronDown, Copy, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { FINISH_LABELS, MATERIAL_FAMILY_LABELS, type Finish, type Material } from '@/domain';
import { cn } from '@/lib/cn';
import { formatM2, formatMl, formatMoney } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import {
  DEFAULT_RATES,
  EDGE_PROFILES,
  EDGE_PROFILE_LABELS,
  EDGE_SIDES,
  EDGE_SIDES_LABELS,
  PIECE_KINDS,
  PIECE_KIND_LABELS,
  edgeMl,
  pieceAreaM2,
  type EdgeProfile,
  type EdgeSides,
  type PieceInput,
  type PieceKind,
} from '../api/pricing';
import { NumberInput } from './NumberInput';
import { SelectField } from './SelectField';

interface PieceEditorProps {
  index: number;
  piece: PieceInput;
  materials: Material[];
  /** m² disponibles en stock par matière (absent = pas de droit de lecture du stock). */
  stockByMaterial?: ReadonlyMap<string, number>;
  errors?: Partial<Record<keyof PieceInput, string>>;
  onChange: (patch: Partial<PieceInput>) => void;
  onRemove?: () => void;
  onDuplicate: () => void;
}

/** Une pièce du devis : matière, épaisseur, finition, dimensions, chants, découpes. */
export function PieceEditor({
  index,
  piece,
  materials,
  stockByMaterial,
  errors = {},
  onChange,
  onRemove,
  onDuplicate,
}: PieceEditorProps) {
  const expert = useUiStore((s) => s.expertMode);
  const [more, setMore] = useState(false);
  const material = materials.find((m) => m.id === piece.material_id);
  const area = pieceAreaM2(piece.length_mm, piece.width_mm, piece.quantity);
  const ml = edgeMl(piece.length_mm, piece.width_mm, piece.edge_sides, piece.quantity);
  const stock = material && stockByMaterial ? (stockByMaterial.get(material.id) ?? 0) : null;
  const showMore = expert || more;

  const pickMaterial = (id: string) => {
    const m = materials.find((x) => x.id === id);
    if (!m) return;
    onChange({
      material_id: id,
      thickness_mm: m.thicknesses_mm.includes(piece.thickness_mm)
        ? piece.thickness_mm
        : (m.thicknesses_mm[0] ?? 20),
      finish: m.finishes.includes(piece.finish) ? piece.finish : (m.finishes[0] ?? 'poli'),
    });
  };

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary-ink">
            {index + 1}
          </span>
          <span className="truncate font-display font-semibold">
            {piece.label || PIECE_KIND_LABELS[piece.kind]}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onDuplicate}
            aria-label={`Dupliquer la pièce ${index + 1}`}
          >
            <Copy />
          </Button>
          {onRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onRemove}
              aria-label={`Retirer la pièce ${index + 1}`}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <SelectField
          label="Type de pièce"
          value={piece.kind}
          onChange={(v) => onChange({ kind: v as PieceKind })}
          options={PIECE_KINDS.map((k) => ({ value: k, label: PIECE_KIND_LABELS[k] }))}
        />
        <FormField label="Désignation" hint="Ex. « Plan îlot », « Marches escalier »">
          <Input
            value={piece.label}
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder={PIECE_KIND_LABELS[piece.kind]}
          />
        </FormField>
      </div>

      <SelectField
        label="Matière"
        required
        value={piece.material_id || undefined}
        onChange={pickMaterial}
        error={errors.material_id}
        placeholder="Choisir la pierre…"
        options={materials.map((m) => ({
          value: m.id,
          label: `${m.name} · ${MATERIAL_FAMILY_LABELS[m.family]} · ${formatMoney(m.sale_price_m2)}/m²`,
        }))}
        hint={
          material ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              {stock === null ? null : stock > 0 ? (
                <Badge tone="success">En stock · {formatM2(stock, 1)}</Badge>
              ) : (
                <Badge tone="warning">Sur commande</Badge>
              )}
              <span>Origine : {material.origin}</span>
            </span>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Épaisseur"
          value={String(piece.thickness_mm)}
          onChange={(v) => onChange({ thickness_mm: Number(v) })}
          options={(material?.thicknesses_mm ?? [20, 30]).map((t) => ({
            value: String(t),
            label: `${t / 10} cm`,
          }))}
        />
        <SelectField
          label="Finition"
          value={piece.finish}
          onChange={(v) => onChange({ finish: v as Finish })}
          options={(material?.finishes ?? ['poli']).map((f) => ({
            value: f,
            label: FINISH_LABELS[f],
          }))}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <FormField label="Longueur" required error={errors.length_mm}>
          <NumberInput
            value={piece.length_mm}
            onValueChange={(v) => onChange({ length_mm: v })}
            unit="mm"
          />
        </FormField>
        <FormField label="Largeur" required error={errors.width_mm}>
          <NumberInput
            value={piece.width_mm}
            onValueChange={(v) => onChange({ width_mm: v })}
            unit="mm"
          />
        </FormField>
        <FormField label="Quantité" error={errors.quantity}>
          <NumberInput
            value={piece.quantity}
            min={1}
            onValueChange={(v) => onChange({ quantity: v })}
            unit="u"
          />
        </FormField>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <SelectField
          label="Chants façonnés"
          value={piece.edge_sides}
          onChange={(v) => onChange({ edge_sides: v as EdgeSides })}
          options={EDGE_SIDES.map((s) => ({ value: s, label: EDGE_SIDES_LABELS[s] }))}
        />
        <SelectField
          label="Profil du chant"
          value={piece.edge_profile}
          disabled={piece.edge_sides === 'aucun'}
          onChange={(v) => {
            const p = v as EdgeProfile;
            onChange({ edge_profile: p, edge_price: DEFAULT_RATES.edgePerMl[p] });
          }}
          options={EDGE_PROFILES.map((p) => ({ value: p, label: EDGE_PROFILE_LABELS[p] }))}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Découpes</legend>
        <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          <Counter
            label="Évier"
            value={piece.cut_sink}
            onChange={(v) => onChange({ cut_sink: v })}
          />
          <Counter
            label="Plaque"
            value={piece.cut_hob}
            onChange={(v) => onChange({ cut_hob: v })}
          />
          <Counter
            label="Robinet"
            value={piece.cut_tap}
            onChange={(v) => onChange({ cut_tap: v })}
          />
        </div>
      </fieldset>

      {!expert && (
        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-primary-ink"
          aria-expanded={more}
        >
          <ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />
          Plus d'options
        </button>
      )}
      {showMore && (
        <FormField label="Prix du chant" hint="Tarif par défaut du profil, modifiable">
          <NumberInput
            value={piece.edge_price}
            onValueChange={(v) => onChange({ edge_price: v })}
            unit="FCFA/ml"
          />
        </FormField>
      )}

      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-primary/20 bg-primary/5 px-3 py-2 text-sm"
        aria-live="polite"
      >
        <span>
          Surface : <strong className="num">{formatM2(area)}</strong>
        </span>
        <span>
          Chants : <strong className="num">{formatMl(ml)}</strong>
        </span>
      </div>
    </Card>
  );
}

function Counter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-control border border-border p-2 sm:flex-col">
      <span className="text-sm text-muted-foreground sm:text-xs">{label}</span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(Math.max(0, value - 1))}
          aria-label={`Retirer une découpe ${label.toLowerCase()}`}
        >
          −
        </Button>
        <span className="num w-6 text-center font-semibold" aria-label={`${label} : ${value}`}>
          {value}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(value + 1)}
          aria-label={`Ajouter une découpe ${label.toLowerCase()}`}
        >
          +
        </Button>
      </div>
    </div>
  );
}
