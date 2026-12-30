import { useEffect, useState } from 'react';
import { notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { EntityOf } from '@/domain';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import { usePurchaseActions } from '../api/usePurchaseActions';
import { NumberField, TextField } from './fields';

type PurchaseOrder = EntityOf<'purchase_orders'>;
type SupplierInvoice = EntityOf<'supplier_invoices'>;

/** Saisie de la facture fournisseur d'un bon de commande (montant et échéance pré-remplis). */
export function InvoiceDialog({
  po,
  open,
  onOpenChange,
}: {
  po: PurchaseOrder;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { run } = usePurchaseActions();
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(todayIso());
  const [total, setTotal] = useState<number | null>(po.total);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setNumber('');
      setDate(todayIso());
      setTotal(po.total);
    }
  }, [open, po.total]);
  const save = async () => {
    if (!number.trim() || !total) return;
    setSaving(true);
    try {
      const inv = await run((a) => a.createInvoice(po, { number, issue_date: date, total }));
      notify.success('Facture fournisseur enregistrée', `Échéance le ${formatDate(inv.due_date)}`);
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Facture fournisseur</DialogTitle>
          <DialogDescription>Bon {po.number} · l'échéance suit les conditions du fournisseur.</DialogDescription>
        </DialogHeader>
        <TextField label="N° de facture du fournisseur" required autoFocus value={number} onChange={setNumber} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Date de facture" value={date} onChange={setDate} hint="AAAA-MM-JJ" />
          <NumberField label="Montant TTC" unit="FCFA" value={total} onChange={setTotal} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={!number.trim() || !total} loading={saving} onClick={() => void save()}>
            Enregistrer la facture
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Paiement (total ou partiel) d'une facture fournisseur. */
export function PayDialog({
  invoice,
  onOpenChange,
}: {
  invoice: SupplierInvoice | null;
  onOpenChange: (v: boolean) => void;
}) {
  const { run } = usePurchaseActions();
  const remaining = invoice ? invoice.total - invoice.amount_paid : 0;
  const [amount, setAmount] = useState<number | null>(remaining);
  const [saving, setSaving] = useState(false);
  useEffect(() => setAmount(remaining), [remaining, invoice?.id]);
  const save = async () => {
    if (!invoice || !amount) return;
    setSaving(true);
    try {
      const updated = await run((a) => a.pay(invoice, amount));
      notify.success(
        updated.status === 'payee' ? 'Facture soldée' : 'Paiement enregistré',
        `Reste à payer : ${formatMoney(updated.total - updated.amount_paid)}`,
      );
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!invoice} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Payer la facture {invoice?.number}</DialogTitle>
          <DialogDescription>
            Reste à payer : {formatMoney(remaining)} · échéance {formatDate(invoice?.due_date)}
          </DialogDescription>
        </DialogHeader>
        <NumberField label="Montant payé" unit="FCFA" value={amount} onChange={setAmount} />
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setAmount(remaining)}>
            Tout
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAmount(Math.round(remaining / 2))}>
            Moitié
          </Button>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button size="lg" disabled={!amount || amount <= 0 || amount > remaining} loading={saving} onClick={() => void save()}>
            Enregistrer le paiement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
