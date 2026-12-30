/* eslint-disable no-restricted-imports -- test : base Dexie isolée ; l'exemption des fichiers de test d'eslint.config.js est écrasée par le bloc des features. */
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AppProviders, createQueryClient } from '@/app/providers';
import { DEMO_PASSWORD, useAuth } from '@/auth';
import { LocalAuthService } from '@/auth/authService';
import { readConfig } from '@/data/config';
import type { DataRuntime } from '@/data/datasource';
import { ArtechDexie } from '@/data/local/db';
import { LocalDataSource } from '@/data/local/localRepository';
import { ensureLocalSeed } from '@/data/seed';
import { todayIso } from '@/lib/format';
import { useSalesSettings } from '../hooks/useSalesSettings';
import { numberMatcher } from './numbering';
import { buildLines, computeTotals, piecesSummary, type PieceInput } from './pricing';
import { useSalesService } from './salesService';

function Gate({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  return session ? <>{children}</> : null;
}

function useFlow() {
  const settings = useSalesSettings();
  return { service: useSalesService(settings), settings };
}

describe('Devis → commande → factures → encaissement (mode local)', () => {
  it('un devis devient une commande, des factures numérotées et payées', async () => {
    localStorage.clear();
    const db = new ArtechDexie(`artech-sales-${Math.random()}`);
    await ensureLocalSeed(db);
    await new LocalAuthService(db).signIn('comptable@artech.tg', DEMO_PASSWORD);
    const source = new LocalDataSource(db);
    const runtime: DataRuntime = { config: readConfig({}), source, db, supabase: null };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AppProviders runtime={runtime} queryClient={createQueryClient()}>
        <Gate>{children}</Gate>
      </AppProviders>
    );
    const { result } = renderHook(() => useFlow(), { wrapper });
    // Le comptable ne lit pas `settings` (system.settings.view) : valeurs par défaut (TVA 18 %, DEV/CMD/FAC/AV).
    await waitFor(() => expect(result.current?.service).toBeTruthy(), { timeout: 15000 });
    expect(result.current.settings.vatRate).toBe(18);
    const { service } = result.current;
    const today = todayIso();

    const client = (await source.repo('clients').list({ limit: 1 }))[0]!;
    const mat = (await source.repo('materials').list({ limit: 1 }))[0]!;
    const piece: PieceInput = {
      key: 'p',
      kind: 'plan',
      label: 'Plan cuisine',
      material_id: mat.id,
      thickness_mm: mat.thicknesses_mm[0]!,
      finish: mat.finishes[0]!,
      length_mm: 3200,
      width_mm: 650,
      quantity: 1,
      edge_sides: 'avant_cotes',
      edge_profile: 'droit',
      edge_price: 6500,
      cut_sink: 1,
      cut_hob: 1,
      cut_tap: 1,
    };
    const opts = {
      waste_rate: 10,
      pose: true,
      pose_price_m2: 9000,
      transport: true,
      transport_price: 50000,
      discount: 0,
      tax_rate: 18,
    };
    const lines = buildLines(
      [piece],
      opts,
      new Map([
        [
          mat.id,
          {
            id: mat.id,
            name: mat.name,
            sale_price_m2: mat.sale_price_m2,
            cost_m2: mat.purchase_price_m2,
          },
        ],
      ]),
    );
    const totals = computeTotals(lines, 25000, 18, piecesSummary([piece]));

    const quote = await service.createQuote({
      client_id: client.id,
      lead_id: null,
      issue_date: today,
      valid_until: today,
      site_address: 'Bè, Lomé',
      waste_rate: 10,
      notes: null,
      lines,
      totals,
    });
    expect(quote.number).toMatch(numberMatcher('DEV-{YYYY}-{####}', Number(today.slice(0, 4))));
    expect(quote.total).toBe(totals.total);
    expect(await source.repo('quote_lines').count({ where: { quote_id: quote.id } })).toBe(
      lines.length,
    );

    // Nouvelle version : même numéro, V2, l'ancienne expire.
    const v2 = await service.createQuote({
      client_id: client.id,
      lead_id: null,
      issue_date: today,
      valid_until: today,
      site_address: null,
      waste_rate: 10,
      notes: null,
      lines,
      totals,
      versionOf: quote,
    });
    expect(v2.number).toBe(quote.number);
    expect(v2.version).toBe(2);
    expect((await source.repo('quotes').get(quote.id))!.status).toBe('expire');

    const order = await service.convertToOrder(v2, {
      depositRate: 50,
      expectedDate: null,
      orderDate: today,
    });
    expect(order.total).toBe(v2.total);
    expect((await source.repo('quotes').get(v2.id))!.status).toBe('accepte');
    // Idempotent : un 2e clic ne crée pas de 2e commande.
    expect(
      (await service.convertToOrder(v2, { depositRate: 50, expectedDate: null, orderDate: today }))
        .id,
    ).toBe(order.id);

    const deposit = await service.createInvoice(order, {
      type: 'acompte',
      percent: 50,
      issueDate: today,
      dueDays: 0,
    });
    const final = await service.createInvoice(order, {
      type: 'finale',
      percent: 0,
      issueDate: today,
      dueDays: 15,
    });
    expect(deposit.subtotal + final.subtotal).toBe(totals.net);
    expect(deposit.total + final.total).toBe(order.total);
    // Numérotation continue : la finale suit l'acompte.
    const seq = (n: string) => Number(n.split('-').pop());
    expect(seq(final.number)).toBe(seq(deposit.number) + 1);
    await expect(
      service.createInvoice(order, { type: 'finale', percent: 0, issueDate: today, dueDays: 15 }),
    ).rejects.toThrow('déjà entièrement facturée');

    // Encaissements : acompte en Mobile Money, finale en 2 fois + avoir.
    await service.recordPayment(
      deposit,
      {
        amount: deposit.total,
        method: 'mobile_money',
        paid_at: today,
        reference: 'T-Money 123',
        cheque_due_date: null,
        cash_account_id: null,
        notes: null,
      },
      today,
    );
    expect((await source.repo('invoices').get(deposit.id))!.status).toBe('payee');

    await service.recordPayment(
      final,
      {
        amount: 100000,
        method: 'especes',
        paid_at: today,
        reference: null,
        cheque_due_date: null,
        cash_account_id: null,
        notes: null,
      },
      today,
    );
    const partial = (await source.repo('invoices').get(final.id))!;
    expect(partial.status).toBe('partiellement_payee');
    await expect(
      service.recordPayment(
        partial,
        {
          amount: partial.total,
          method: 'especes',
          paid_at: today,
          reference: null,
          cheque_due_date: null,
          cash_account_id: null,
          notes: null,
        },
        today,
      ),
    ).rejects.toThrow('dépasse');

    const note = await service.createCreditNote(
      partial,
      { amount: 5000, reason: 'Geste commercial', issueDate: today },
      today,
    );
    expect(note.number).toMatch(/^AV-\d{4}-\d{4}$/);
    const rest = partial.total - partial.amount_paid - 5000;
    await service.recordPayment(
      (await source.repo('invoices').get(final.id))!,
      {
        amount: rest,
        method: 'cheque',
        paid_at: today,
        reference: 'CHQ 1',
        cheque_due_date: today,
        cash_account_id: null,
        notes: null,
      },
      today,
    );
    expect((await source.repo('invoices').get(final.id))!.status).toBe('payee');

    await db.delete();
  }, 60000);
});
