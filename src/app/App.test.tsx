import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate, useRoutes, type NavigateFunction } from 'react-router-dom';
import { readConfig } from '@/data/config';
import { ArtechDexie } from '@/data/local/db';
import { LocalDataSource } from '@/data/local/localRepository';
import type { DataRuntime } from '@/data/datasource';
import { AppProviders, createQueryClient } from './providers';
import { buildRoutes } from './router';

// Routeur « mémoire » non-data (le data router de jsdom est incompatible avec l'AbortSignal de Node 26).
const routes = buildRoutes();
function Routes({ onNavigate }: { onNavigate: (n: NavigateFunction) => void }) {
  onNavigate(useNavigate());
  return useRoutes(routes);
}

function setup(path = '/') {
  const db = new ArtechDexie(`artech-app-${Math.random()}`);
  const runtime: DataRuntime = {
    config: readConfig({}),
    source: new LocalDataSource(db),
    db,
    supabase: null,
  };
  let navigate: NavigateFunction = () => undefined;
  render(
    <AppProviders runtime={runtime} queryClient={createQueryClient()}>
      <MemoryRouter
        initialEntries={[path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes onNavigate={(n) => (navigate = n)} />
      </MemoryRouter>
    </AppProviders>,
  );
  return { db, router: { navigate: (to: string) => act(() => navigate(to)) } };
}

describe('Application (mode local)', () => {
  beforeEach(() => localStorage.clear());

  it('redirige vers la connexion, connecte la secrétaire et masque les menus interdits', async () => {
    const user = userEvent.setup();
    const { db, router } = setup('/');
    expect(
      await screen.findByRole('heading', { name: 'Connexion' }, { timeout: 15000 }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('E-mail'), 'secretaire@artech.tg');
    await user.type(screen.getByLabelText('Mot de passe'), 'artech2026');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    const nav = await screen.findByRole(
      'navigation',
      { name: 'Navigation principale' },
      { timeout: 15000 },
    );
    expect(within(nav).getByText('Clients')).toBeInTheDocument();
    expect(within(nav).queryByText('Paie')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Trésorerie')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Utilisateurs')).not.toBeInTheDocument();
    // Route protégée par rôle
    await router.navigate('/systeme/utilisateurs');
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument();
    await db.delete();
  }, 40000);

  it('refuse un mauvais mot de passe', async () => {
    const user = userEvent.setup();
    const { db } = setup('/connexion');
    await screen.findByRole('heading', { name: 'Connexion' }, { timeout: 15000 });
    await user.type(screen.getByLabelText('E-mail'), 'admin@artech.tg');
    await user.type(screen.getByLabelText('Mot de passe'), 'faux');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByText('E-mail ou mot de passe incorrect.')).toBeInTheDocument();
    await db.delete();
  }, 40000);

  it("l'administrateur voit tout le menu et la page Utilisateurs", async () => {
    const user = userEvent.setup();
    const { db, router } = setup('/connexion');
    await screen.findByRole('heading', { name: 'Connexion' }, { timeout: 15000 });
    await user.click(screen.getByRole('button', { name: /Administrateur/ }));
    const nav = await screen.findByRole(
      'navigation',
      { name: 'Navigation principale' },
      { timeout: 15000 },
    );
    expect(within(nav).getByText('Paie')).toBeInTheDocument();
    expect(within(nav).getByText("Journal d'audit")).toBeInTheDocument();
    await router.navigate('/systeme/utilisateurs');
    expect(
      (await screen.findAllByText('admin@artech.tg', {}, { timeout: 10000 })).length,
    ).toBeGreaterThan(0);
    await db.delete();
  }, 40000);
});
