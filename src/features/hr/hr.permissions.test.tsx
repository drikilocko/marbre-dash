import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate, useRoutes, type NavigateFunction } from 'react-router-dom';
import { AppProviders, createQueryClient } from '@/app/providers';
import { buildRoutes } from '@/app/router';
import { DEFAULT_ROLES, hasPermission } from '@/auth/rbac';
import { readConfig } from '@/data/config';
import { getDataRuntime, resetDataRuntime } from '@/data/datasource';
import { hrAccess } from './lib/access';
import manifest from './manifest';

const perms = (code: string) => DEFAULT_ROLES.find((r) => r.code === code)!.permissions;

describe('Droits RH par rôle', () => {
  it('la Secrétaire gère les dossiers, présences et congés, sans salaires ni paie', () => {
    const a = hrAccess(perms('secretaire'));
    expect(a).toMatchObject({
      viewEmployees: true,
      createEmployee: true,
      punch: true,
      requestLeave: true,
      validateLeave: true,
      viewSafety: true,
      viewSalary: false,
      editContract: false,
      viewPayroll: false,
      runPayroll: false,
      validatePayroll: false,
      exportPayroll: false,
      editSettings: false,
    });
  });

  it('le Comptable voit salaires et paie mais ne pointe pas', () => {
    const a = hrAccess(perms('comptable'));
    expect(a).toMatchObject({
      viewSalary: true,
      viewPayroll: true,
      runPayroll: true,
      validatePayroll: true,
      punch: false,
      validateLeave: false,
    });
  });

  it("l'Administrateur a tous les droits RH", () => {
    expect(Object.values(hrAccess(perms('admin'))).every(Boolean)).toBe(true);
  });

  it('toutes les routes de paie et de solde exigent une permission que la Secrétaire n’a pas', () => {
    const sensitive = manifest.routes.filter(
      (r) => r.path.startsWith('/rh/paie') || r.path.endsWith('/solde'),
    );
    expect(sensitive.length).toBeGreaterThanOrEqual(5);
    for (const r of sensitive) {
      expect(r.permission).toBeDefined();
      expect(hasPermission(perms('secretaire'), r.permission!)).toBe(false);
      expect(hasPermission(perms('comptable'), r.permission!)).toBe(true);
    }
    const payrollNav = manifest.nav.find((n) => n.id === 'hr.payroll')!;
    expect(hasPermission(perms('secretaire'), payrollNav.permission!)).toBe(false);
  });

  it('chaque commande Ctrl+K pointe vers une route du module', () => {
    const paths = manifest.routes.map((r) => r.path);
    for (const c of manifest.commands ?? []) expect(paths).toContain(c.path.split('?')[0]);
  });
});

/* ------------------------------ Intégration UI ------------------------------ */

const routes = buildRoutes();
function Routes({ onNavigate }: { onNavigate: (n: NavigateFunction) => void }) {
  onNavigate(useNavigate());
  return useRoutes(routes);
}

function setup(path = '/connexion') {
  // Source locale (IndexedDB simulée) créée par la fabrique publique de @/data.
  resetDataRuntime();
  const runtime = getDataRuntime(readConfig({}));
  const db = { delete: () => runtime.db?.delete() ?? Promise.resolve() };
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
  return { db, runtime, go: (to: string) => act(() => navigate(to)) };
}

async function login(email: string) {
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Connexion' }, { timeout: 30000 });
  await user.type(screen.getByLabelText('E-mail'), email);
  await user.type(screen.getByLabelText('Mot de passe'), 'artech2026');
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
  return {
    user,
    nav: await screen.findByRole(
      'navigation',
      { name: 'Navigation principale' },
      { timeout: 30000 },
    ),
  };
}

describe('Écrans RH (mode local)', () => {
  // Pré-charge les pages paresseuses : la transformation à froid peut être lente en CI.
  beforeAll(async () => {
    await Promise.all([import('./pages/EmployeeDetailPage'), import('./pages/PayrollPage')]);
  }, 240000);
  beforeEach(() => localStorage.clear());

  it('Secrétaire : pas de menu Paie, route refusée, fiche employé sans onglet Paie ni salaire', async () => {
    const { db, runtime, go } = setup();
    const { user, nav } = await login('secretaire@artech.tg');
    expect(within(nav).getByText('Employés')).toBeInTheDocument();
    expect(within(nav).queryByText('Paie')).not.toBeInTheDocument();

    await go('/rh/paie');
    expect(await screen.findByText('Accès refusé', {}, { timeout: 20000 })).toBeInTheDocument();

    const [employee] = await runtime.source.repo('employees').list({ limit: 1 });
    await go(`/rh/employes/${employee!.id}`);
    const tabs = await screen.findByRole('tablist', {}, { timeout: 30000 });
    expect(within(tabs).getByRole('tab', { name: 'Présences' })).toBeInTheDocument();
    expect(within(tabs).queryByRole('tab', { name: 'Paie' })).not.toBeInTheDocument();
    await user.click(within(tabs).getByRole('tab', { name: 'Contrat' }));
    expect(await screen.findByText(/salaire et le RIB sont confidentiels/i)).toBeInTheDocument();
    expect(screen.queryByText('Salaire de base')).not.toBeInTheDocument();
    await db.delete();
  }, 180000);

  it('Comptable : la paie affiche l’avertissement de barème et les paies de démonstration', async () => {
    const { db, go } = setup();
    await login('comptable@artech.tg');
    await go('/rh/paie');
    expect(
      await screen.findByRole('heading', { name: 'Paie' }, { timeout: 30000 }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Barème à valider par votre comptable.').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Payée', {}, { timeout: 20000 })).length).toBeGreaterThan(0);
    await db.delete();
  }, 180000);
});
