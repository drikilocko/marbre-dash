import { Calculator, Check, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth';
import {
  EmptyState,
  ErrorState,
  FormWizard,
  LoadingState,
  PageHeader,
  notify,
  type WizardStep,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useEntity, useList } from '@/data';
import {
  CLIENT_TYPE_LABELS,
  FINISH_LABELS,
  PROJECT_TYPES,
  PROJECT_TYPE_LABELS,
  UNITS,
  UNIT_LABELS,
  type Client,
  type Material,
  type ProjectType,
  type Unit,
} from '@/domain';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber, todayIso } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import {
  DEFAULT_RATES,
  buildLines,
  computeTotals,
  defaultPosePrice,
  defaultWasteRate,
  piecesSummary,
  type FreeLine,
  type MaterialPrice,
  type PieceInput,
  type QuoteOptions,
} from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { NumberInput } from '../components/NumberInput';
import { PieceEditor } from '../components/PieceEditor';
import { SelectField } from '../components/SelectField';
import { TotalsPanel } from '../components/TotalsPanel';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { addDaysIso } from '../lib/dates';
import { quoteLabel } from '../lib/labels';
import { pieceErrors, quoteClientStepSchema, quoteOptionsSchema } from '../schemas/quote';

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

function emptyPiece(material?: Material, previous?: PieceInput): PieceInput {
  return {
    key: newKey(),
    kind: previous?.kind ?? 'plan',
    label: '',
    material_id: previous?.material_id ?? material?.id ?? '',
    thickness_mm: previous?.thickness_mm ?? material?.thicknesses_mm[0] ?? 20,
    finish: previous?.finish ?? material?.finishes[0] ?? 'poli',
    length_mm: 0,
    width_mm: previous?.width_mm ?? 0,
    quantity: 1,
    edge_sides: previous?.edge_sides ?? 'avant',
    edge_profile: previous?.edge_profile ?? 'droit',
    edge_price: previous?.edge_price ?? DEFAULT_RATES.edgePerMl.droit,
    cut_sink: 0,
    cut_hob: 0,
    cut_tap: 0,
  };
}

export default function QuoteConfiguratorPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fromId = params.get('from');
  const mode = params.get('mode') === 'version' ? 'version' : 'duplicate';
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const canStock = usePermission('stock.view');
  const expert = useUiStore((s) => s.expertMode);

  const clients = useList('clients', { orderBy: { field: 'name' } });
  const materials = useList('materials', {
    where: { is_active: true },
    orderBy: { field: 'name' },
  });
  const slabs = useList('slabs', { where: { status: 'disponible' } }, { enabled: canStock });
  const recentQuotes = useList('quotes', {
    orderBy: { field: 'created_at', direction: 'desc' },
    limit: 40,
  });
  const source = useEntity('quotes', fromId);
  const sourceLines = useList(
    'quote_lines',
    { where: { quote_id: fromId ?? '' }, orderBy: { field: 'position' } },
    { enabled: Boolean(fromId) },
  );
  const leadId = params.get('lead');
  const lead = useEntity('leads', leadId);

  /* ------------------------------- État du devis ------------------------------- */
  const [clientId, setClientId] = useState<string | null>(params.get('client'));
  const [search, setSearch] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('plan_travail');
  const [siteAddress, setSiteAddress] = useState('');
  const [pieces, setPieces] = useState<PieceInput[]>([]);
  const [freeLines, setFreeLines] = useState<FreeLine[]>([]);
  const [opts, setOpts] = useState<QuoteOptions & { validity_days: number; notes: string }>({
    waste_rate: DEFAULT_RATES.wasteRate.default,
    pose: true,
    pose_price_m2: DEFAULT_RATES.posePerM2.default,
    transport: true,
    transport_price: DEFAULT_RATES.transportLome,
    discount: 0,
    tax_rate: settings.vatRate,
    validity_days: DEFAULT_RATES.validityDays,
    notes: '',
  });
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);

  // TVA des paramètres (chargés après le premier rendu).
  useEffect(() => setOpts((o) => ({ ...o, tax_rate: settings.vatRate })), [settings.vatRate]);

  // Matière la plus utilisée dans les derniers devis : proposée par défaut.
  const recentMaterialLines = useList('quote_lines', {
    where: { kind: 'matiere' },
    orderBy: { field: 'created_at', direction: 'desc' },
    limit: 200,
  });
  const favoriteMaterial = useMemo(() => {
    const ms = materials.data ?? [];
    const counts = new Map<string, number>();
    for (const l of recentMaterialLines.data ?? [])
      if (l.material_id) counts.set(l.material_id, (counts.get(l.material_id) ?? 0) + 1);
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return ms.find((m) => m.id === best) ?? ms[0];
  }, [materials.data, recentMaterialLines.data]);

  // Pré-remplissage : devis source (version / duplication), prospect, dernier client, matière la plus utilisée.
  useEffect(() => {
    if (initialized.current || !materials.data) return;
    if (fromId && (!source.data || !sourceLines.data)) return;
    if (leadId && lead.isPending) return;
    if (recentMaterialLines.isPending) return;
    initialized.current = true;
    const q = source.data;
    if (q) {
      setClientId(q.client_id);
      setSiteAddress(q.site_address ?? '');
      setOpts((o) => ({
        ...o,
        waste_rate: q.waste_rate,
        pose: false,
        transport: false,
        discount: q.discount,
      }));
      setFreeLines(
        (sourceLines.data ?? []).map((l) => ({
          key: newKey(),
          kind: l.kind,
          description: l.description,
          quantity: l.quantity,
          unit: l.unit,
          unit_price: l.unit_price,
          unit_cost: l.unit_cost,
        })),
      );
      return;
    }
    if (lead.data) {
      if (lead.data.client_id) setClientId(lead.data.client_id);
      setProjectType(lead.data.project_type);
    } else if (!params.get('client') && recentQuotes.data?.[0]) {
      setClientId(recentQuotes.data[0].client_id);
    }
    setPieces([emptyPiece(favoriteMaterial)]);
  }, [
    materials.data,
    source.data,
    sourceLines.data,
    fromId,
    lead.data,
    lead.isPending,
    leadId,
    params,
    recentQuotes.data,
    recentMaterialLines.isPending,
    favoriteMaterial,
  ]);

  const client = (clients.data ?? []).find((c) => c.id === clientId) ?? null;
  useEffect(() => {
    if (client && !siteAddress && !fromId)
      setSiteAddress([client.address, client.district, client.city].filter(Boolean).join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?.id]);

  // Défauts métier selon le type de projet.
  const applyProjectType = (t: ProjectType) => {
    setProjectType(t);
    setOpts((o) => ({ ...o, waste_rate: defaultWasteRate(t), pose_price_m2: defaultPosePrice(t) }));
    setPieces((ps) =>
      ps.map((p) =>
        p.length_mm === 0
          ? {
              ...p,
              kind:
                t === 'escalier' ? 'marche' : t === 'dallage' || t === 'facade' ? 'dalle' : 'plan',
              edge_sides: t === 'dallage' || t === 'facade' ? 'aucun' : p.edge_sides,
            }
          : p,
      ),
    );
  };

  /* --------------------------------- Calculs --------------------------------- */
  const materialPrices = useMemo(
    () =>
      new Map<string, MaterialPrice>(
        (materials.data ?? []).map((m) => [
          m.id,
          {
            id: m.id,
            name: m.name,
            sale_price_m2: m.sale_price_m2,
            cost_m2: m.cmup_m2 > 0 ? m.cmup_m2 : m.purchase_price_m2,
          },
        ]),
      ),
    [materials.data],
  );
  const stockByMaterial = useMemo(() => {
    if (!canStock || !slabs.data) return undefined;
    const m = new Map<string, number>();
    for (const s of slabs.data) m.set(s.material_id, (m.get(s.material_id) ?? 0) + s.area_m2);
    return m;
  }, [canStock, slabs.data]);

  const discount = discountMode === 'percent' ? null : opts.discount; // le % est converti après calcul du HT
  const lines = useMemo(
    () =>
      buildLines(pieces, opts, materialPrices, freeLines, {
        finish: (f) => FINISH_LABELS[f].toLowerCase(),
      }),
    [pieces, opts, materialPrices, freeLines],
  );
  const summary = piecesSummary(pieces);
  const subtotalPreview = lines.reduce((s, l) => s + l.total, 0);
  const effectiveDiscount =
    discount ?? Math.round((subtotalPreview * Math.min(100, discountPercent)) / 100);
  const totals = computeTotals(lines, effectiveDiscount, opts.tax_rate, summary);

  /* -------------------------------- Validation -------------------------------- */
  const validateClient = () => {
    const ok = quoteClientStepSchema.safeParse({
      client_id: clientId ?? undefined,
      site_address: siteAddress || null,
    }).success;
    if (!ok) notify.error(new Error('Choisissez le client du devis.'), 'Client manquant');
    return ok;
  };
  const validatePieces = () => {
    setShowErrors(true);
    if (pieces.length === 0 && freeLines.length === 0) {
      notify.error(new Error('Ajoutez au moins une pièce.'), 'Devis vide');
      return false;
    }
    const bad = pieces.findIndex((p) => Object.keys(pieceErrors(p)).length > 0);
    if (bad >= 0) {
      notify.error(new Error(`Complétez la pièce ${bad + 1} (matière et dimensions en mm).`));
      return false;
    }
    return true;
  };
  const validateOptions = () => {
    const r = quoteOptionsSchema.safeParse({ ...opts, discount: effectiveDiscount });
    if (!r.success) notify.error(new Error(r.error.issues[0]?.message ?? 'Options invalides'));
    return r.success;
  };

  const submit = async () => {
    if (!clientId) return;
    if (lines.length === 0) {
      notify.error(new Error('Le devis ne contient aucune ligne.'));
      return;
    }
    setSaving(true);
    try {
      const issue = todayIso();
      const q = await service.createQuote({
        client_id: clientId,
        lead_id: leadId ?? source.data?.lead_id ?? null,
        issue_date: issue,
        valid_until: addDaysIso(issue, opts.validity_days),
        site_address: siteAddress.trim() || null,
        waste_rate: opts.waste_rate,
        notes: opts.notes.trim() || null,
        lines,
        totals,
        versionOf: mode === 'version' ? source.data : null,
      });
      notify.success(`Devis ${quoteLabel(q)} créé`, formatMoney(q.total));
      navigate(`/devis/${q.id}`, { replace: true });
    } catch (e) {
      notify.error(e, 'Création du devis impossible');
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------- Rendu ---------------------------------- */
  if (materials.isError || clients.isError)
    return (
      <ErrorState
        error={materials.error ?? clients.error}
        onRetry={() => {
          void materials.refetch();
          void clients.refetch();
        }}
      />
    );
  if (
    materials.isPending ||
    clients.isPending ||
    (fromId && (source.isPending || sourceLines.isPending))
  )
    return <LoadingState rows={6} label="Préparation du configurateur…" />;
  if ((materials.data ?? []).length === 0)
    return (
      <EmptyState
        icon={Calculator}
        title="Aucune matière au catalogue"
        description="Ajoutez des matières dans le stock pour pouvoir chiffrer un devis."
        action={
          <Button asChild variant="outline">
            <Link to="/stock">Ouvrir le stock</Link>
          </Button>
        }
      />
    );

  const filteredClients = (clients.data ?? [])
    .filter((c) => {
      if (!search.trim()) return true;
      const s = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(s) ||
        c.phone.replace(/\s/g, '').includes(s.replace(/\s/g, '')) ||
        (c.company ?? '').toLowerCase().includes(s) ||
        c.code.toLowerCase().includes(s)
      );
    })
    .slice(0, search ? 12 : 6);

  const steps: WizardStep[] = [
    {
      id: 'client',
      title: 'Client',
      description: 'Pour qui est ce devis ? Le dernier client utilisé est proposé.',
      validate: validateClient,
      content: (
        <div className="flex flex-col gap-4">
          {client ? (
            <Card className="flex items-center justify-between gap-3 border-primary/40 p-4">
              <div className="min-w-0">
                <p className="truncate font-display font-semibold">{client.name}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {CLIENT_TYPE_LABELS[client.type]} · {client.phone} · {client.city}
                </p>
              </div>
              {!fromId || mode === 'duplicate' ? (
                <Button type="button" variant="outline" onClick={() => setClientId(null)}>
                  Changer
                </Button>
              ) : null}
            </Card>
          ) : (
            <>
              <Input
                icon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nom, téléphone, code client…"
                aria-label="Rechercher un client"
                autoFocus
              />
              <ul className="grid gap-2 sm:grid-cols-2" aria-label="Clients">
                {filteredClients.map((c) => (
                  <li key={c.id}>
                    <ClientChoice client={c} onPick={() => setClientId(c.id)} />
                  </li>
                ))}
              </ul>
              {filteredClients.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucun client ne correspond.</p>
              )}
              <Button asChild variant="outline" className="self-start">
                <Link to="/clients/nouveau">
                  <UserPlus /> Créer un client
                </Link>
              </Button>
            </>
          )}
          <SelectField
            label="Type de projet"
            value={projectType}
            onChange={(v) => applyProjectType(v as ProjectType)}
            options={PROJECT_TYPES.map((t) => ({ value: t, label: PROJECT_TYPE_LABELS[t] }))}
            hint="Ajuste la perte, le prix de pose et les chants par défaut."
          />
          <FormField label="Adresse du chantier">
            <Input
              value={siteAddress}
              onChange={(e) => setSiteAddress(e.target.value)}
              placeholder="Quartier, rue, ville"
            />
          </FormField>
        </div>
      ),
    },
    {
      id: 'pieces',
      title: 'Pièces',
      description: 'Dimensions en millimètres : les m² et les ml se calculent tout seuls.',
      validate: validatePieces,
      content: (
        <div className="flex flex-col gap-3">
          {pieces.map((p, i) => (
            <PieceEditor
              key={p.key}
              index={i}
              piece={p}
              materials={materials.data ?? []}
              stockByMaterial={stockByMaterial}
              errors={showErrors ? pieceErrors(p) : {}}
              onChange={(patch) =>
                setPieces((ps) => ps.map((x) => (x.key === p.key ? { ...x, ...patch } : x)))
              }
              onDuplicate={() =>
                setPieces((ps) => [
                  ...ps.slice(0, i + 1),
                  { ...p, key: newKey() },
                  ...ps.slice(i + 1),
                ])
              }
              onRemove={
                pieces.length > 1 || freeLines.length > 0
                  ? () => setPieces((ps) => ps.filter((x) => x.key !== p.key))
                  : undefined
              }
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() =>
              setPieces((ps) => [...ps, emptyPiece(favoriteMaterial, ps[ps.length - 1])])
            }
          >
            <Plus /> Ajouter une pièce
          </Button>
          {freeLines.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {formatNumber(freeLines.length)} ligne(s) reprise(s) du devis d'origine : modifiables
              à l'étape suivante.
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'options',
      title: 'Options',
      description: 'Pose, transport, perte et remise.',
      validate: validateOptions,
      content: (
        <div className="flex flex-col gap-4">
          <ToggleRow
            label="Pose sur chantier"
            checked={opts.pose}
            onChange={(v) => setOpts((o) => ({ ...o, pose: v }))}
          >
            <NumberInput
              aria-label="Prix de pose au m²"
              value={opts.pose_price_m2}
              onValueChange={(v) => setOpts((o) => ({ ...o, pose_price_m2: v }))}
              unit="FCFA/m²"
            />
          </ToggleRow>
          <ToggleRow
            label="Transport et manutention"
            checked={opts.transport}
            onChange={(v) => setOpts((o) => ({ ...o, transport: v }))}
          >
            <NumberInput
              aria-label="Forfait transport"
              value={opts.transport_price}
              onValueChange={(v) => setOpts((o) => ({ ...o, transport_price: v }))}
              unit="FCFA"
            />
          </ToggleRow>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Perte / chute" hint="Ajoutée à la surface de matière facturée">
              <NumberInput
                value={opts.waste_rate}
                decimals={1}
                onValueChange={(v) => setOpts((o) => ({ ...o, waste_rate: v }))}
                unit="%"
              />
            </FormField>
            <div className="flex flex-col gap-1.5">
              <FormField label={discountMode === 'amount' ? 'Remise (FCFA HT)' : 'Remise (%)'}>
                {discountMode === 'amount' ? (
                  <NumberInput
                    value={opts.discount}
                    onValueChange={(v) => setOpts((o) => ({ ...o, discount: v }))}
                    unit="FCFA"
                  />
                ) : (
                  <NumberInput
                    value={discountPercent}
                    decimals={1}
                    onValueChange={setDiscountPercent}
                    unit="%"
                  />
                )}
              </FormField>
              <button
                type="button"
                className="min-h-11 self-start text-sm text-primary-ink md:min-h-0"
                onClick={() => setDiscountMode((m) => (m === 'amount' ? 'percent' : 'amount'))}
              >
                {discountMode === 'amount' ? 'Saisir en %' : 'Saisir en FCFA'}
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Validité du devis">
              <NumberInput
                value={opts.validity_days}
                min={1}
                onValueChange={(v) => setOpts((o) => ({ ...o, validity_days: v }))}
                unit="jours"
              />
            </FormField>
            {expert && (
              <FormField label="Taux de TVA" hint="Par défaut : paramètres société">
                <NumberInput
                  value={opts.tax_rate}
                  decimals={2}
                  onValueChange={(v) => setOpts((o) => ({ ...o, tax_rate: v }))}
                  unit="%"
                />
              </FormField>
            )}
          </div>
          <FreeLinesEditor lines={freeLines} onChange={setFreeLines} />
          <FormField label="Note pour le client">
            <Textarea
              value={opts.notes}
              onChange={(e) => setOpts((o) => ({ ...o, notes: e.target.value }))}
              placeholder="Délais, conditions particulières…"
            />
          </FormField>
        </div>
      ),
    },
    {
      id: 'recap',
      title: 'Récapitulatif',
      description: 'Vérifiez puis créez le devis (brouillon, modifiable par une nouvelle version).',
      content: (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {lines.map((l, i) => (
                <li key={i} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{l.description}</p>
                    <p className="num text-xs text-muted-foreground">
                      {formatNumber(l.quantity, l.unit === 'u' || l.unit === 'forfait' ? 0 : 2)}{' '}
                      {UNIT_LABELS[l.unit]} × {formatMoney(l.unit_price)}
                    </p>
                  </div>
                  <span className="num shrink-0 font-medium">{formatMoney(l.total)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="h-fit p-4">
            {client && (
              <p className="mb-3 text-sm">
                <span className="text-muted-foreground">Client : </span>
                <strong>{client.name}</strong>
              </p>
            )}
            <TotalsPanel totals={totals} vatLabel={`TVA ${formatNumber(opts.tax_rate, 0)} %`} />
          </Card>
        </div>
      ),
    },
  ];

  return (
    <div className="pb-24 md:pb-0">
      <PageHeader
        title={
          source.data
            ? mode === 'version'
              ? `Nouvelle version de ${quoteLabel(source.data)}`
              : `Copie de ${quoteLabel(source.data)}`
            : 'Nouveau devis'
        }
        description="Client → pièces → options → récapitulatif."
        icon={Calculator}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="p-4 md:p-6">
          <FormWizard
            steps={steps}
            onSubmit={submit}
            submitting={saving}
            submitLabel="Créer le devis"
            onCancel={() => navigate(-1)}
          />
        </Card>
        <aside className="hidden xl:block">
          <Card className="sticky top-24 p-4">
            <p className="mb-3 font-display font-semibold">En direct</p>
            <TotalsPanel totals={totals} vatLabel={`TVA ${formatNumber(opts.tax_rate, 0)} %`} />
          </Card>
        </aside>
      </div>
      {/* Barre de total sur téléphone / tablette */}
      <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] z-20 border-t border-border bg-popover/95 px-4 py-2 backdrop-blur md:bottom-0 xl:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Total TTC</span>
          <span className="num font-display text-lg font-semibold">
            {formatMoney(totals.total)}
          </span>
          <LiveMargin rate={totals.margin_rate} />
        </div>
      </div>
    </div>
  );
}

function LiveMargin({ rate }: { rate: number | null }) {
  const canCosts = usePermission('costs.view');
  if (!canCosts || rate === null) return <span />;
  return (
    <Badge tone={rate >= 35 ? 'success' : rate >= 20 ? 'warning' : 'danger'}>
      Marge {formatNumber(rate, 1)} %
    </Badge>
  );
}

function ClientChoice({ client, onPick }: { client: Client; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-control border border-border p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent"
    >
      <span className="min-w-0">
        <span className="block truncate font-medium">{client.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {client.code} · {client.phone}
        </span>
      </span>
      <Check className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  children,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
        <span className="font-medium">{label}</span>
      </label>
      <div className={cn('sm:w-56', !checked && 'pointer-events-none opacity-40')}>{children}</div>
    </div>
  );
}

const FREE_KINDS: FreeLine['kind'][] = [
  'faconnage',
  'autre',
  'pose',
  'transport',
  'decoupe',
  'chant',
];
const FREE_KIND_LABELS: Record<FreeLine['kind'], string> = {
  faconnage: 'Façonnage',
  autre: 'Autre',
  pose: 'Pose',
  transport: 'Transport',
  decoupe: 'Découpe',
  chant: 'Chant',
  matiere: 'Matière',
  credence: 'Crédence',
};

/** Lignes libres (vasque fournie, sous-traitance, lignes reprises d'un devis…). */
function FreeLinesEditor({
  lines,
  onChange,
}: {
  lines: FreeLine[];
  onChange: (l: FreeLine[]) => void;
}) {
  const canCosts = usePermission('costs.view');
  const patch = (key: string, p: Partial<FreeLine>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Lignes supplémentaires</p>
      {lines.map((l) => (
        <Card key={l.key} className="grid gap-2 p-3 sm:grid-cols-[1fr_90px_90px_130px_44px]">
          <Input
            aria-label="Désignation"
            value={l.description}
            onChange={(e) => patch(l.key, { description: e.target.value })}
            placeholder="Désignation"
          />
          <NumberInput
            aria-label="Quantité"
            value={l.quantity}
            decimals={2}
            onValueChange={(v) => patch(l.key, { quantity: v })}
          />
          <SelectField
            label={<span className="sr-only">Unité</span>}
            value={l.unit}
            onChange={(v) => patch(l.key, { unit: v as Unit })}
            options={UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
          />
          <NumberInput
            aria-label="Prix unitaire HT"
            value={l.unit_price}
            onValueChange={(v) => patch(l.key, { unit_price: v })}
            unit="FCFA"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Retirer la ligne"
            onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
          >
            <Trash2 />
          </Button>
          {canCosts && (
            <div className="sm:col-span-5 sm:max-w-xs">
              <NumberInput
                aria-label="Coût unitaire"
                value={l.unit_cost}
                onValueChange={(v) => patch(l.key, { unit_cost: v })}
                unit="coût"
              />
            </div>
          )}
          <div className="sm:col-span-5">
            <SelectField
              label={<span className="sr-only">Nature</span>}
              value={l.kind}
              onChange={(v) => patch(l.key, { kind: v as FreeLine['kind'] })}
              options={[...FREE_KINDS, 'matiere', 'credence'].map((k) => ({
                value: k,
                label: FREE_KIND_LABELS[k as FreeLine['kind']],
              }))}
            />
          </div>
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() =>
          onChange([
            ...lines,
            {
              key: newKey(),
              kind: 'autre',
              description: '',
              quantity: 1,
              unit: 'u',
              unit_price: 0,
              unit_cost: 0,
            },
          ])
        }
      >
        <Plus /> Ajouter une ligne
      </Button>
    </div>
  );
}
