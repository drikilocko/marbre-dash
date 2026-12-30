/* eslint-disable no-restricted-imports -- test : base Dexie isolée ; l'exemption des fichiers de test d'eslint.config.js est écrasée par le bloc des features. */
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate, useRoutes, type NavigateFunction } from 'react-router-dom';
import { AppProviders, createQueryClient } from '@/app/providers';
import { buildRoutes } from '@/app/router';
import { DEMO_PASSWORD } from '@/auth';
import { LocalAuthService } from '@/auth/authService';
import { readConfig } from '@/data/config';
import type { DataRuntime } from '@/data/datasource';
import { ArtechDexie } from '@/data/local/db';
import { LocalDataSource } from '@/data/local/localRepository';
import { ensureLocalSeed } from '@/data/seed';

const routes = buildRoutes();
function Routes({ onNavigate }: { onNavigate: (n: NavigateFunction) => void }) {
  onNavigate(useNavigate());
  return useRoutes(routes);
}

async function setup(email: string) {
  localStorage.clear();
  const db = new ArtechDexie(`artech-smoke-${Math.random()}`);
  await ensureLocalSeed(db);
  await new LocalAuthService(db).signIn(email, DEMO_PASSWORD);
  const source = new LocalDataSource(db);
  const runtime: DataRuntime = { config: readConfig({}), source, db, supabase: null };
  let navigate: NavigateFunction = () => undefined;
  render(
    <AppProviders runtime={runtime} queryClient={createQueryClient()}>
      <MemoryRouter
        initialEntries={['/devis']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes onNavigate={(n) => (navigate = n)} />
      </MemoryRouter>
    </AppProviders>,
  );
  return { db, source, go: (to: string) => act(() => navigate(to)) };
}

const T = { timeout: 40000 };
/** Premier rendu : chargement paresseux des pages + seed (lent à froid). */
const FIRST = { timeout: 45000 };

describe('Écrans Commercial (rendu de bout en bout)', () => {
  it("l'administrateur ouvre devis, configurateur, factures, encaissements, clients, prospects, agenda", async () => {
    const { db, source, go } = await setup('admin@artech.tg');
    expect(await screen.findByRole('heading', { name: 'Devis' }, FIRST)).toBeInTheDocument();

    await go('/devis/nouveau');
    expect(await screen.findByRole('heading', { name: 'Nouveau devis' }, T)).toBeInTheDocument();
    expect(await screen.findByText('Type de projet', {}, T)).toBeInTheDocument();

    const quote = (await source.repo('quotes').list({ limit: 1 }))[0]!;
    await go(`/devis/${quote.id}`);
    expect(
      await screen.findByRole('heading', { name: new RegExp(quote.number) }, T),
    ).toBeInTheDocument();
    expect(await screen.findByText('Coût de revient', {}, T)).toBeInTheDocument();

    await go('/commandes');
    expect(await screen.findByRole('heading', { name: 'Commandes' }, T)).toBeInTheDocument();
    const invoice = (await source.repo('invoices').list({ limit: 1 }))[0]!;
    await go(`/factures/${invoice.id}`);
    expect(
      await screen.findByRole('heading', { name: new RegExp(invoice.number) }, T),
    ).toBeInTheDocument();
    await go('/factures');
    expect(await screen.findByRole('heading', { name: 'Factures' }, T)).toBeInTheDocument();
    await go('/encaissements');
    expect(await screen.findByRole('heading', { name: 'Encaissements' }, T)).toBeInTheDocument();

    await go('/clients');
    expect(await screen.findByRole('heading', { name: 'Clients' }, T)).toBeInTheDocument();
    const client = (await source.repo('clients').list({ limit: 1 }))[0]!;
    await go(`/clients/${client.id}`);
    expect(await screen.findByRole('heading', { name: client.name }, T)).toBeInTheDocument();
    await go('/clients/nouveau');
    expect(await screen.findByRole('heading', { name: 'Nouveau client' }, T)).toBeInTheDocument();
    await go('/prospects');
    expect(await screen.findByRole('heading', { name: 'Prospects' }, T)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Négociation' }, T)).toBeInTheDocument();
    await go('/agenda');
    expect(await screen.findByRole('heading', { name: 'Agenda' }, T)).toBeInTheDocument();
    await db.delete();
  }, 400000);

  it('la secrétaire voit un devis sans coût ni marge et ne voit pas les factures', async () => {
    const { db, source, go } = await setup('secretaire@artech.tg');
    expect(await screen.findByRole('heading', { name: 'Devis' }, FIRST)).toBeInTheDocument();
    expect(screen.queryByText('Marge')).not.toBeInTheDocument();
    const quote = (await source.repo('quotes').list({ limit: 1 }))[0]!;
    await go(`/devis/${quote.id}`);
    expect(
      await screen.findByRole('heading', { name: new RegExp(quote.number) }, T),
    ).toBeInTheDocument();
    expect(await screen.findByText('Total TTC', {}, T)).toBeInTheDocument();
    expect(screen.queryByText('Coût de revient')).not.toBeInTheDocument();
    expect(screen.queryByText('Marge brute')).not.toBeInTheDocument();
    await go('/factures');
    expect(await screen.findByText('Accès refusé', {}, T)).toBeInTheDocument();
    await db.delete();
  }, 400000);
});
