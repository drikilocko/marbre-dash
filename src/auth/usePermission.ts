import { useCallback, useMemo } from 'react';
import { hasAnyPermission, hasPermission } from './rbac';
import { useAuth } from './AuthContext';

/**
 * `usePermission('quotes.create')` → true / false.
 * Un tableau exige TOUTES les permissions : `usePermission(['hr.payroll.view', 'costs.view'])`.
 */
export function usePermission(permission: string | readonly string[]): boolean {
  const { session } = useAuth();
  if (!session) return false;
  return hasPermission(session.permissions, permission);
}

/** Fonctions de vérification à utiliser dans des boucles / colonnes de tableau. */
export function usePermissions() {
  const { session } = useAuth();
  const perms = useMemo(() => session?.permissions ?? [], [session]);
  const can = useCallback((p: string | readonly string[]) => hasPermission(perms, p), [perms]);
  const canAny = useCallback((p: readonly string[]) => hasAnyPermission(perms, p), [perms]);
  return { can, canAny, permissions: perms };
}
