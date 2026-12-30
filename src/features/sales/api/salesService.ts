import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSession } from '@/auth';
import { hasPermission } from '@/auth/rbac';
import { queryKeys, useDataSource, type DataSource } from '@/data';
import type { EntityName, InputOf, Invoice, Order, PaymentMethod, Quote } from '@/domain';
import { addDaysIso } from '../lib/dates';
import { nextDocNumber } from './numbering';
import {
  finalInvoiceAmounts,
  htFromTtc,
  invoiceBalance,
  partialInvoiceAmounts,
  statusAfterPayment,
  type ComputedLine,
  type QuoteTotals,
} from './pricing';
import type { SalesSettings } from '../hooks/useSalesSettings';

/** Prochain numéro d'une séquence (documents supprimés inclus : aucun numéro réutilisé). */
async function nextNumber(
  ds: DataSource,
  entity: 'quotes' | 'orders' | 'invoices' | 'credit_notes',
  pattern: string,
  date: string,
): Promise<string> {
  const year = date.slice(0, 4);
  const dateField = entity === 'orders' ? 'order_date' : 'issue_date';
  const rows = (await ds.repo(entity).list({
    includeDeleted: true,
    ranges: [{ field: dateField as never, gte: `${year}-01-01`, lte: `${year}-12-31` }],
  })) as { number: string }[];
  return nextDocNumber(
    pattern,
    rows.map((r) => r.number),
    date,
  ).number;
}

export interface QuoteDraft {
  client_id: string;
  lead_id: string | null;
  issue_date: string;
  valid_until: string;
  site_address: string | null;
  waste_rate: number;
  notes: string | null;
  lines: ComputedLine[];
  totals: QuoteTotals;
  /** Nouvelle version d'un devis existant (même numéro, version + 1). */
  versionOf?: Quote | null;
}

export interface PaymentDraft {
  amount: number;
  method: PaymentMethod;
  paid_at: string;
  reference: string | null;
  cheque_due_date: string | null;
  cash_account_id: string | null;
  notes: string | null;
}

/**
 * Logique métier multi-tables des ventes (devis → commande → facture → encaissement).
 * Toutes les écritures passent par les repositories (validation Zod, audit, permissions).
 */
export function useSalesService(settings: SalesSettings) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const session = useSession();

  return useMemo(() => {
    const invalidate = (...entities: EntityName[]) =>
      Promise.all(entities.map((e) => qc.invalidateQueries({ queryKey: queryKeys.all(e) })));
    const can = (p: string) => hasPermission(session.permissions, p);

    async function createQuote(draft: QuoteDraft): Promise<Quote> {
      const parent = draft.versionOf ?? null;
      let number: string;
      let version = 1;
      if (parent) {
        number = parent.number;
        const siblings = await ds
          .repo('quotes')
          .list({ where: { number: parent.number }, includeDeleted: true });
        version = Math.max(...siblings.map((s) => s.version), parent.version) + 1;
      } else {
        number = await nextNumber(ds, 'quotes', settings.numbering.quote, draft.issue_date);
      }
      const t = draft.totals;
      const quote = await ds.repo('quotes').create({
        number,
        version,
        parent_quote_id: parent?.id ?? null,
        client_id: draft.client_id,
        lead_id: draft.lead_id,
        status: 'brouillon',
        issue_date: draft.issue_date,
        valid_until: draft.valid_until,
        site_address: draft.site_address,
        subtotal: t.subtotal,
        discount: t.discount,
        tax_rate: t.tax_rate,
        tax_amount: t.tax_amount,
        total: t.total,
        cost_total: t.cost_total,
        waste_rate: draft.waste_rate,
        notes: draft.notes,
      });
      await ds
        .repo('quote_lines')
        .createMany(draft.lines.map((l, position) => ({ ...l, quote_id: quote.id, position })));
      if (parent && parent.status !== 'accepte') {
        // L'ancienne version est remplacée par la nouvelle.
        await ds.repo('quotes').update(parent.id, { status: 'expire' });
      }
      if (draft.lead_id) {
        const lead = await ds.repo('leads').get(draft.lead_id);
        if (lead && (lead.stage === 'nouveau' || lead.stage === 'mesures') && can('leads.update'))
          await ds.repo('leads').update(lead.id, { stage: 'devis_envoye' });
      }
      await invalidate('quotes', 'quote_lines', 'leads');
      return quote;
    }

    async function setQuoteStatus(quote: Quote, status: Quote['status']) {
      await ds.repo('quotes').update(quote.id, { status });
      if (quote.lead_id && can('leads.update')) {
        if (status === 'refuse')
          await ds
            .repo('leads')
            .update(quote.lead_id, { stage: 'perdu', lost_reason: 'Devis refusé' });
        if (status === 'envoye') {
          const lead = await ds.repo('leads').get(quote.lead_id);
          if (lead && (lead.stage === 'nouveau' || lead.stage === 'mesures'))
            await ds.repo('leads').update(lead.id, { stage: 'devis_envoye' });
        }
      }
      await invalidate('quotes', 'leads');
    }

    /** Conversion en commande en un clic (devis accepté, acompte demandé). */
    async function convertToOrder(
      quote: Quote,
      opts: { depositRate: number; expectedDate: string | null; orderDate: string },
    ): Promise<Order> {
      const existing = await ds.repo('orders').list({ where: { quote_id: quote.id } });
      if (existing[0]) return existing[0];
      const number = await nextNumber(ds, 'orders', settings.numbering.order, opts.orderDate);
      const order = await ds.repo('orders').create({
        number,
        quote_id: quote.id,
        client_id: quote.client_id,
        status: 'confirmee',
        order_date: opts.orderDate,
        expected_date: opts.expectedDate,
        deposit_amount: Math.round((quote.total * opts.depositRate) / 100),
        total: quote.total,
        notes: quote.site_address ? `Chantier : ${quote.site_address}` : null,
      });
      await ds.repo('quotes').update(quote.id, { status: 'accepte' });
      if (quote.lead_id && can('leads.update'))
        await ds.repo('leads').update(quote.lead_id, { stage: 'gagne', probability: 100 });
      if (can('clients.update')) {
        const client = await ds.repo('clients').get(quote.client_id);
        if (client?.status === 'prospect')
          await ds.repo('clients').update(client.id, { status: 'actif' });
      }
      await invalidate('orders', 'quotes', 'leads', 'clients');
      return order;
    }

    async function orderNetHt(order: Order): Promise<{ net: number; taxRate: number }> {
      if (order.quote_id) {
        const q = await ds.repo('quotes').get(order.quote_id);
        if (q && q.total === order.total)
          return { net: q.subtotal - q.discount, taxRate: q.tax_rate };
      }
      return { net: htFromTtc(order.total, settings.vatRate), taxRate: settings.vatRate };
    }

    /** Facture d'acompte / de situation (pourcentage) ou finale (solde). */
    async function createInvoice(
      order: Order,
      opts: {
        type: 'acompte' | 'situation' | 'finale';
        percent: number;
        issueDate: string;
        dueDays: number;
        projectId?: string | null;
      },
    ): Promise<Invoice> {
      const { net, taxRate } = await orderNetHt(order);
      const previous = (await ds.repo('invoices').list({ where: { order_id: order.id } })).filter(
        (i) => i.status !== 'annulee' && i.type !== 'avoir',
      );
      const amounts =
        opts.type === 'finale'
          ? finalInvoiceAmounts({ net_ht: net, total_ttc: order.total }, previous)
          : partialInvoiceAmounts(net, opts.percent, taxRate);
      if (amounts.total <= 0)
        throw new Error('Rien à facturer : la commande est déjà entièrement facturée.');
      const number = await nextNumber(ds, 'invoices', settings.numbering.invoice, opts.issueDate);
      const invoice = await ds.repo('invoices').create({
        number,
        client_id: order.client_id,
        order_id: order.id,
        project_id: opts.projectId ?? previous.find((p) => p.project_id)?.project_id ?? null,
        type: opts.type,
        status: 'emise',
        issue_date: opts.issueDate,
        due_date: addDaysIso(opts.issueDate, opts.dueDays),
        subtotal: amounts.subtotal,
        tax_rate: taxRate,
        tax_amount: amounts.tax_amount,
        total: amounts.total,
        amount_paid: 0,
      });
      // Lignes : finale sans facture antérieure → reprise des lignes du devis, sinon une ligne forfait.
      const quoteLines =
        opts.type === 'finale' && previous.length === 0 && order.quote_id
          ? await ds
              .repo('quote_lines')
              .list({ where: { quote_id: order.quote_id }, orderBy: { field: 'position' } })
          : [];
      const q = order.quote_id ? await ds.repo('quotes').get(order.quote_id) : null;
      const sumLines = quoteLines.reduce((s, l) => s + l.total, 0);
      if (quoteLines.length && q && sumLines - q.discount === amounts.subtotal) {
        const rows: InputOf<'invoice_lines'>[] = quoteLines.map((l, position) => ({
          invoice_id: invoice.id,
          position,
          description: l.description,
          quantity: l.quantity,
          unit: l.unit,
          unit_price: l.unit_price,
          tax_rate: taxRate,
          total: l.total,
        }));
        if (q.discount > 0)
          rows.push({
            invoice_id: invoice.id,
            position: rows.length,
            description: 'Remise commerciale',
            quantity: 1,
            unit: 'forfait',
            unit_price: -q.discount,
            tax_rate: taxRate,
            total: -q.discount,
          });
        await ds.repo('invoice_lines').createMany(rows);
      } else {
        const label =
          opts.type === 'acompte'
            ? `Acompte ${opts.percent} % sur commande ${order.number}`
            : opts.type === 'situation'
              ? `Situation de travaux ${opts.percent} % — commande ${order.number}`
              : `Solde de la commande ${order.number}`;
        await ds.repo('invoice_lines').create({
          invoice_id: invoice.id,
          position: 0,
          description: label,
          quantity: 1,
          unit: 'forfait',
          unit_price: amounts.subtotal,
          tax_rate: taxRate,
          total: amounts.subtotal,
        });
      }
      await invalidate('invoices', 'invoice_lines');
      return invoice;
    }

    async function creditedAmount(invoiceId: string): Promise<number> {
      const notes = await ds.repo('credit_notes').list({ where: { invoice_id: invoiceId } });
      return notes.filter((n) => n.status !== 'rembourse').reduce((s, n) => s + n.amount, 0);
    }

    /** Encaissement : crée le paiement, met à jour la facture et (si autorisé) la trésorerie. */
    async function recordPayment(invoice: Invoice, draft: PaymentDraft, today: string) {
      const credited = await creditedAmount(invoice.id);
      const balance = invoiceBalance(invoice, credited);
      if (draft.amount <= 0) throw new Error('Le montant doit être positif.');
      if (draft.amount > balance)
        throw new Error('Le montant dépasse le reste à payer de la facture.');
      const payment = await ds.repo('payments').create({
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        amount: draft.amount,
        method: draft.method,
        paid_at: draft.paid_at,
        reference: draft.reference,
        cheque_due_date: draft.method === 'cheque' ? draft.cheque_due_date : null,
        cash_account_id: draft.cash_account_id,
        notes: draft.notes,
      });
      const paid = invoice.amount_paid + draft.amount;
      await ds.repo('invoices').update(invoice.id, {
        amount_paid: paid,
        status: statusAfterPayment(invoice, paid, credited, today),
      });
      if (draft.cash_account_id && can('finance.create') && can('finance.update')) {
        await ds.repo('transactions').create({
          cash_account_id: draft.cash_account_id,
          type: 'encaissement',
          amount: draft.amount,
          occurred_at: draft.paid_at,
          label: `Encaissement facture ${invoice.number}`,
          category: 'ventes',
          reference: draft.reference,
          payment_id: payment.id,
        });
        const account = await ds.repo('cash_accounts').get(draft.cash_account_id);
        if (account)
          await ds
            .repo('cash_accounts')
            .update(account.id, { balance: account.balance + draft.amount });
      }
      await invalidate('payments', 'invoices', 'transactions', 'cash_accounts');
      return payment;
    }

    /** Avoir sur une facture (numérotation AV continue), imputé sur le reste à payer. */
    async function createCreditNote(
      invoice: Invoice,
      opts: { amount: number; reason: string; issueDate: string },
      today: string,
    ) {
      const credited = await creditedAmount(invoice.id);
      const max = invoice.total - credited;
      if (opts.amount <= 0 || opts.amount > max)
        throw new Error("Le montant de l'avoir doit être positif et ne pas dépasser la facture.");
      const number = await nextNumber(
        ds,
        'credit_notes',
        settings.numbering.credit_note,
        opts.issueDate,
      );
      const note = await ds.repo('credit_notes').create({
        number,
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        issue_date: opts.issueDate,
        amount: opts.amount,
        reason: opts.reason,
        status: 'impute',
      });
      await ds.repo('invoices').update(invoice.id, {
        status: statusAfterPayment(invoice, invoice.amount_paid, credited + opts.amount, today),
      });
      await invalidate('credit_notes', 'invoices');
      return note;
    }

    /** Relance graduée : niveau + 1, activité « relance » et rappel pour l'utilisateur. */
    async function remind(invoice: Invoice, today: string, note?: string) {
      const level = invoice.reminder_level + 1;
      await ds.repo('invoices').update(invoice.id, {
        reminder_level: level,
        status:
          invoice.due_date < today && invoice.status !== 'payee' ? 'en_retard' : invoice.status,
      });
      if (can('leads.create'))
        await ds.repo('activities').create({
          type: 'relance',
          subject: `Relance n° ${level} — facture ${invoice.number}`,
          description: note ?? null,
          client_id: invoice.client_id,
          assigned_to: session.user.id,
          due_at: new Date().toISOString(),
          done_at: new Date().toISOString(),
        });
      if (can('notifications.create'))
        await ds.repo('notifications').create({
          user_id: session.user.id,
          title: `Relance n° ${level} envoyée`,
          body: `Facture ${invoice.number}`,
          level: 'info',
          link: `/factures/${invoice.id}`,
          entity: 'invoices',
          entity_id: invoice.id,
        });
      await invalidate('invoices', 'activities', 'notifications');
    }

    return {
      createQuote,
      setQuoteStatus,
      convertToOrder,
      createInvoice,
      recordPayment,
      createCreditNote,
      remind,
      creditedAmount,
    };
  }, [ds, qc, session, settings]);
}
