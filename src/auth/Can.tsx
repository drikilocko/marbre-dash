import type { ReactNode } from 'react';
import { usePermissions } from './usePermission';

interface CanProps {
  /** Permission(s) requise(s) — toutes. */
  I?: string | readonly string[];
  /** Au moins une de ces permissions. */
  any?: readonly string[];
  /** Rendu si refusé (par défaut rien). */
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Affiche ses enfants seulement si l'utilisateur a la permission.
 * @example <Can I="costs.view"><MarginBadge /></Can>
 */
export function Can({ I, any, fallback = null, children }: CanProps) {
  const { can, canAny } = usePermissions();
  const ok = (I ? can(I) : true) && (any ? canAny(any) : true);
  return <>{ok ? children : fallback}</>;
}
