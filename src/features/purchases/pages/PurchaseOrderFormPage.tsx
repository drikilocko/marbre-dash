import { Gem, Package, ShoppingBag, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FormWizard, notify, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { UNIT_LABELS, type EntityOf } from '@/domain';
import { formatMoney, todayIso } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { addDays, lineTotal, poTotals } from '../api/purchaseLogic';
import { usePurchaseActions, type PoDraftLine } from '../api/usePurchaseActions';
import { Chips, NumberField, SelectField, TextField } from '../components/fields';
import { CUSTOMS_LABELS, usePurchaseLookups } from '../components/PurchaseBits';

type Customs = EntityOf<'purchase_orders'>['customs_status'];
const LAST_SUPPLIER = 'artech.purchases.lastSupplier';

interface LineDraft extends PoDraftLine {
  key: string;
  kind: 'material' | 'consumable';
}

export default function PurchaseOrderFormPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const lookups = usePurchaseLookups();
  const { run } = usePurchaseActions();
  const expert = useUiStore((s) => s.expertMode);
  const [supplierId, setSupplierId] = useState<string | null>(
    params.get('fournisseur') ?? localStorage.getItem(LAST_SUPPLIER),
  );
  const [orderDate, setOrderDate] = useState(todayIso());
  const [expected, setExpected] = useState<string>('');
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [container, setContainer] = useState('');
  const [customs, setCustoms] = useState<Customs>('non_applicable');
  const [fees, setFees] = useState({ freight_cost: 0, customs_cost: 0, other_costs: 0 });
  const [sendNow, setSendNow] = useState<'envoye' | 'brouillon'>('envoye');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const supplier = supplierId ? lookups.supplierById.get(supplierId) : undefined;
  const imported = Boolean(supplier && supplier.country.toLowerCase() !== 'togo');

  // Date attendue et statut douanier déduits du fournisseur.
  useEffect(() => {
    if (!supplier) return;
    setExpected(addDays(orderDate, supplier.lead_time_days));
    setCustoms(supplier.country.toLowerCase() !== 'togo' ? 'en_transit' : 'non_applicable');
  }, [supplier, orderDate]);

  const totals = useMemo(() => poTotals(lines, fees), [lines, fees]);
  const supplierMaterials = useMemo(() => {
    const cats = supplier?.categories ?? [];
    const list = lookups.materials.filter((m) => m.is_active);
    const preferred = list.filter((m) => cats.includes(m.family));
    return preferred.length ? [...preferred, ...list.filter((m) => !cats.includes(m.family))] : list;
  }, [lookups.materials, supplier]);

  const addLine = (kind: LineDraft['kind']) =>
    setLines((ls) => [
      ...ls,
      {
        key: crypto.randomUUID(),
        kind,
        material_id: null,
        consumable_id: null,
        description: '',
        quantity: kind === 'material' ? 50 : 10,
        unit: kind === 'material' ? 'm2' : 'u',
        unit_price: 0,
      },
    ]);
  const patchLine = (key: string, patch: Partial<LineDraft>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const pickArticle = (l: LineDraft, id: string | null) => {
    if (!id) return;
    if (l.kind === 'material') {
      const m = lookups.materialById.get(id);
      if (m)
        patchLine(l.key, {
          material_id: id,
          description: `${m.name} — tranches ${(m.thicknesses_mm[0] ?? 20) / 10} cm`,
          unit: 'm2',
          unit_price: m.purchase_price_m2,
        });
    } else {
      const c = lookups.consumables.find((x) => x.id === id);
      if (c) patchLine(l.key, { consumable_id: id, description: c.name, unit: c.unit, unit_price: c.unit_cost });
    }
  };

  const submit = async () => {
    if (!supplierId) return;
    setSaving(true);
    try {
      const po = await run((a) =>
        a.createOrder({
          supplier_id: supplierId,
          order_date: orderDate,
          expected_date: expected || null,
          status: sendNow,
          container_number: container.trim() || null,
          customs_status: customs,
          notes: notes.trim() || null,
          ...fees,
          lines: lines.map(({ key: _k, kind: _kind, ...l }) => l),
        }),
      );
      localStorage.setItem(LAST_SUPPLIER, supplierId);
      notify.success(`Bon ${po.number} créé`, formatMoney(po.total));
      navigate(`/achats/commandes/${po.id}`, { replace: true });
    } catch (e) {
      notify.error(e, 'Impossible de créer le bon de commande');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nouveau bon de commande" description="Trois étapes, prix du catalogue pré-remplis." icon={ShoppingBag} />
      <Card className="p-5">
        <FormWizard
          submitLabel={sendNow === 'envoye' ? 'Créer et envoyer' : 'Enregistrer le brouillon'}
          submitting={saving}
          onCancel={() => navigate('/achats/commandes')}
          onSubmit={submit}
          steps={[
            {
              id: 'fournisseur',
              title: 'Fournisseur',
              validate: () => {
                const ok = Boolean(supplierId);
                setErrors(ok ? {} : { supplier: 'Choisissez le fournisseur.' });
                return ok;
              },
              content: (
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField
                    label="Fournisseur"
                    required
                    value={supplierId}
                    error={errors.supplier}
                    onChange={setSupplierId}
                    options={lookups.suppliers.map((s) => ({ value: s.id, label: s.name, hint: s.country }))}
                    className="sm:col-span-2"
                  />
                  <TextField label="Date de commande" value={orderDate} onChange={setOrderDate} hint="AAAA-MM-JJ" />
                  <TextField
                    label="Livraison attendue"
                    value={expected}
                    onChange={setExpected}
                    hint={supplier ? `Délai habituel : ${supplier.lead_time_days} jours` : 'AAAA-MM-JJ'}
                  />
                </div>
              ),
            },
            {
              id: 'lignes',
              title: 'Articles',
              validate: () => {
                const bad = lines.some(
                  (l) => !(l.material_id || l.consumable_id) || l.quantity <= 0 || l.unit_price < 0,
                );
                const msg = !lines.length ? 'Ajoutez au moins un article.' : bad ? 'Complétez chaque ligne (article, quantité).' : '';
                setErrors(msg ? { lines: msg } : {});
                return !msg;
              },
              content: (
                <div className="flex flex-col gap-3">
                  {lines.map((l) => (
                    <div key={l.key} className="grid gap-2 rounded-control border border-border p-3 sm:grid-cols-[1fr_110px_140px_44px] sm:items-end">
                      <SelectField
                        label={l.kind === 'material' ? 'Matière' : 'Consommable'}
                        value={l.material_id ?? l.consumable_id}
                        onChange={(v) => pickArticle(l, v)}
                        options={
                          l.kind === 'material'
                            ? supplierMaterials.map((m) => ({ value: m.id, label: m.name, hint: m.code }))
                            : lookups.consumables.map((c) => ({ value: c.id, label: c.name, hint: c.code }))
                        }
                      />
                      <NumberField label="Quantité" unit={UNIT_LABELS[l.unit]} value={l.quantity} onChange={(v) => patchLine(l.key, { quantity: v ?? 0 })} />
                      <NumberField label="Prix unitaire" unit="FCFA" value={l.unit_price} onChange={(v) => patchLine(l.key, { unit_price: v ?? 0 })} />
                      <Button variant="ghost" size="icon" aria-label="Supprimer la ligne" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <Trash2 />
                      </Button>
                      <p className="num text-right text-xs text-muted-foreground sm:col-span-4">
                        {formatMoney(lineTotal(l.quantity, l.unit_price))}
                      </p>
                    </div>
                  ))}
                  {errors.lines && <p role="alert" className="text-sm text-danger">{errors.lines}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="lg" onClick={() => addLine('material')}>
                      <Gem /> Ajouter une matière
                    </Button>
                    <Button variant="outline" size="lg" onClick={() => addLine('consumable')}>
                      <Package /> Ajouter un consommable
                    </Button>
                  </div>
                  <p className="num text-right font-display text-lg font-semibold">Sous-total : {formatMoney(totals.subtotal)}</p>
                </div>
              ),
            },
            {
              id: 'frais',
              title: imported ? 'Importation & frais' : 'Validation',
              content: (
                <div className="flex flex-col gap-4">
                  {(imported || expert) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextField label="N° de container" value={container} onChange={setContainer} placeholder="MSCU1234567" />
                      <SelectField
                        label="Dédouanement"
                        value={customs}
                        onChange={(v) => v && setCustoms(v as Customs)}
                        options={(Object.keys(CUSTOMS_LABELS) as Customs[]).map((c) => ({ value: c, label: CUSTOMS_LABELS[c] }))}
                      />
                      <NumberField label="Transport / fret" unit="FCFA" value={fees.freight_cost} onChange={(v) => setFees((f) => ({ ...f, freight_cost: v ?? 0 }))} />
                      <NumberField label="Douane" unit="FCFA" value={fees.customs_cost} onChange={(v) => setFees((f) => ({ ...f, customs_cost: v ?? 0 }))} />
                      <NumberField
                        label="Autres frais (transit, manutention)"
                        unit="FCFA"
                        value={fees.other_costs}
                        onChange={(v) => setFees((f) => ({ ...f, other_costs: v ?? 0 }))}
                        className="sm:col-span-2"
                        hint="Les frais d'approche sont répartis sur le coût des articles à la réception."
                      />
                    </div>
                  )}
                  <TextField label="Notes" value={notes} onChange={setNotes} />
                  <div className="rounded-control border border-primary/25 bg-primary/10 p-4">
                    <div className="num flex justify-between text-sm"><span>Articles</span><span>{formatMoney(totals.subtotal)}</span></div>
                    <div className="num flex justify-between text-sm"><span>Frais d'approche</span><span>{formatMoney(totals.fees_total)}</span></div>
                    <div className="num mt-2 flex justify-between font-display text-xl font-semibold text-primary-ink">
                      <span>Total</span>
                      <span>{formatMoney(totals.total)}</span>
                    </div>
                  </div>
                  <Chips
                    ariaLabel="Statut"
                    value={sendNow}
                    onChange={setSendNow}
                    options={[
                      { value: 'envoye', label: 'Envoyer au fournisseur' },
                      { value: 'brouillon', label: 'Garder en brouillon' },
                    ]}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
