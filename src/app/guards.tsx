import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { hasPermission } from '@/auth/rbac';
import { SplashScreen } from './pages/SplashScreen';
import { ForbiddenPage } from './pages/ForbiddenPage';

/** Route protégée : redirige vers /connexion si personne n'est connecté. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'booting') return <SplashScreen />;
  if (status === 'anonymous')
    return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/** Route protégée par permission (rôle) : écran « Accès refusé » sinon. */
export function RequirePermission({
  permission,
  children,
}: {
  permission?: string | readonly string[];
  children: ReactNode;
}) {
  const { session } = useAuth();
  if (permission && !hasPermission(session?.permissions ?? [], permission))
    return <ForbiddenPage />;
  return <>{children}</>;
}
