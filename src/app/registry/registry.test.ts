import { DEFAULT_ROLES } from '@/auth/rbac';
import { manifests, navItemForPath, navItems, visibleNav } from './index';

const perms = (code: string) => DEFAULT_ROLES.find((r) => r.code === code)!.permissions;

describe('registre des modules', () => {
  it('découvre les manifestes de toutes les features', () => {
    expect(manifests.map((m) => m.id)).toEqual(
      expect.arrayContaining([
        'dashboard',
        'crm',
        'sales',
        'projects',
        'production',
        'stock',
        'purchases',
        'hr',
        'finance',
        'reports',
        'system',
      ]),
    );
    const ids = navItems.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('masque les entrées selon le rôle', () => {
    const sec = visibleNav(perms('secretaire')).map((n) => n.id);
    expect(sec).toContain('crm.clients');
    expect(sec).not.toContain('hr.payroll');
    expect(sec).not.toContain('finance.treasury');
    expect(sec).not.toContain('system.users');
    expect(visibleNav(perms('admin'))).toHaveLength(navItems.length);
  });

  it('rattache une sous-page à son entrée de menu', () => {
    expect(navItemForPath('/clients/123')?.id).toBe('crm.clients');
    expect(navItemForPath('/stock/tranches')?.id).toBe('stock.slabs');
    expect(navItemForPath('/')?.id).toBe('dashboard.home');
  });
});
