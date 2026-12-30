import { Banknote, Building2, Landmark, Smartphone, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { usePermission } from '@/auth';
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
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useList } from '@/data';
import type { Invoice, PaymentMethod } from '@/domain';
import { cn } from '@/lib/cn';
import { formatMoney, todayIso } from '@/lib/format';
import { invoiceBalance } from '../api/pricing';
import { useSalesService } from '../api/salesService';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { NumberInput } from './NumberInput';
import { SelectField } from './SelectField';

const METHODS: { value: PaymentMethod | 'tmoney' | 'flooz'; label: string; icon: LucideIcon }[] = [
  { value: 'especes', label: 'Espèces', icon: Banknote },
  { value: 'virement', label: 'Virement', icon: Building2 },
  { value: 'cheque', label: 'Chèque', icon: Landmark },
  { value: 'tmoney', label: 'T-Money', icon: Smartphone },
  { value: 'flooz', label: 'Flooz', icon: Smartphone },
];

/** Compte de trésorerie proposé selon le mode de paiement. */
function accountTypeFor(method: string): 'caisse' | 'banque' | 'mobile_money' {
  if (method === 'especes') return 'caisse';
  if (method === 'tmoney' || method === 'flooz') return 'mobile_money';
  return 'banque';
}

/** Encaissement d'une facture en une étape : montant (reste dû pré-rempli), mode, référence. */
export function PaymentDialog({
  invoice,
  credited,
  onClose,
  onDone,
}: {
  invoice: Invoice;
  credited: number;
  onClose: () => void;
  onDone?: () => void;
}) {
  const settings = useSalesSettings();
  const service = useSalesService(settings);
  const canFinance = usePermission('finance.view');
  const accounts = useList(
    'cash_accounts',
    { where: { is_active: true } },
    { enabled: canFinance },
  );
  const balance = invoiceBalance(invoice, credited);
  const [amount, setAmount] = useState(balance);
  const [method, setMethod] = useState<(typeof METHODS)[number]['value']>('especes');
  const [paidAt, setPaidAt] = useState(todayIso());
  const [reference, setReference] = useState('');
  const [chequeDue, setChequeDue] = useState(todayIso());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const suggested = (accounts.data ?? []).find((a) => a.type === accountTypeFor(method));
  const account = accountId ?? suggested?.id ?? null;

  const submit = async () => {
    setSaving(true);
    try {
      const mobile = method === 'tmoney' || method === 'flooz';
      const ref = reference.trim();
      await service.recordPayment(
        invoice,
        {
          amount,
          method: mobile ? 'mobile_money' : method,
          paid_at: paidAt,
          reference: mobile
            ? `${method === 'tmoney' ? 'T-Money' : 'Flooz'}${ref ? ` ${ref}` : ''}`
            : ref || null,
          cheque_due_date: method === 'cheque' ? chequeDue : null,
          cash_account_id: account,
          notes: null,
        },
        todayIso(),
      );
      notify.success(`${formatMoney(amount)} encaissés`, `Facture ${invoice.number}`);
      onDone?.();
      onClose();
    } catch (e) {
      notify.error(e, 'Encaissement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Encaisser — {invoice.number}</DialogTitle>
          <DialogDescription>Reste à payer : {formatMoney(balance)}</DialogDescription>
        </DialogHeader>
        <FormField label="Montant reçu" required>
          <NumberInput value={amount} onValueChange={setAmount} unit="FCFA" autoFocus />
        </FormField>
        <div
          role="radiogroup"
          aria-label="Mode de paiement"
          className="grid grid-cols-3 gap-2 sm:grid-cols-5"
        >
          {METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={method === m.value}
              onClick={() => {
                setMethod(m.value);
                setAccountId(null);
              }}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center gap-1 rounded-control border text-xs transition-colors',
                method === m.value
                  ? 'border-primary bg-primary/15 text-primary-ink'
                  : 'border-border text-muted-foreground hover:border-primary/40',
              )}
            >
              <m.icon className="h-5 w-5" />
              {m.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Date">
            <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </FormField>
          <FormField
            label={
              method === 'cheque'
                ? 'N° de chèque'
                : method === 'virement'
                  ? 'Référence'
                  : 'Référence (optionnel)'
            }
          >
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </FormField>
          {method === 'cheque' && (
            <FormField label="Échéance du chèque">
              <Input type="date" value={chequeDue} onChange={(e) => setChequeDue(e.target.value)} />
            </FormField>
          )}
          {canFinance && (accounts.data ?? []).length > 0 && (
            <SelectField
              label="Compte de trésorerie"
              value={account}
              onChange={setAccountId}
              options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            size="lg"
            loading={saving}
            disabled={amount <= 0 || amount > balance}
            onClick={() => void submit()}
          >
            Encaisser {formatMoney(amount)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
