import { DEFAULT_ROLES, grants, hasAnyPermission, hasPermission, permissionCatalog } from './rbac';

const role = (code: string) => DEFAULT_ROLES.find((r) => r.code === code)!.permissions;

describe('grants', () => {
  it('gère *, l’égalité et les jokers par préfixe', () => {
    expect(grants('*', 'hr.payroll.view')).toBe(true);
    expect(grants('clients.view', 'clients.view')).toBe(true);
    expect(grants('clients.*', 'clients.delete')).toBe(true);
    expect(grants('hr.*', 'hr.payroll.view')).toBe(true);
    expect(grants('clients.*', 'leads.view')).toBe(false);
    expect(grants('quotes.view', 'quotes.create')).toBe(false);
  });
});

describe('rôles par défaut', () => {
  it('Administrateur : accès total', () => {
    for (const p of permissionCatalog()) expect(hasPermission(role('admin'), p.code)).toBe(true);
  });

  it('Comptable : finances, paie, marges ; pas l’administration', () => {
    const c = role('comptable');
    expect(
      hasPermission(c, [
        'invoices.create',
        'payments.create',
        'hr.payroll.validate',
        'finance.export',
        'costs.view',
      ]),
    ).toBe(true);
    expect(hasPermission(c, 'hr.contracts.view')).toBe(true);
    expect(hasPermission(c, 'system.users.view')).toBe(false);
    expect(hasPermission(c, 'clients.delete')).toBe(false);
  });

  it('Secrétaire : clients, devis sans coûts, RH administrative sans salaires ni paie', () => {
    const s = role('secretaire');
    expect(
      hasPermission(s, [
        'clients.create',
        'leads.update',
        'quotes.create',
        'projects.update',
        'hr.attendance.create',
        'hr.leaves.validate',
      ]),
    ).toBe(true);
    expect(hasPermission(s, 'stock.view')).toBe(true);
    expect(hasPermission(s, 'stock.update')).toBe(false);
    expect(hasPermission(s, 'costs.view')).toBe(false);
    expect(hasPermission(s, 'hr.payroll.view')).toBe(false);
    expect(hasPermission(s, 'hr.contracts.view')).toBe(false);
    expect(hasPermission(s, 'finance.view')).toBe(false);
    expect(hasPermission(s, 'quotes.delete')).toBe(false);
  });

  it('hasPermission exige TOUTES les permissions, hasAnyPermission UNE seule', () => {
    const s = role('secretaire');
    expect(hasPermission(s, ['clients.view', 'finance.view'])).toBe(false);
    expect(hasAnyPermission(s, ['clients.view', 'finance.view'])).toBe(true);
    expect(hasPermission(s, [])).toBe(true);
  });
});
