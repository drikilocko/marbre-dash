import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  createBrowserRouter,
  createHashRouter,
  Navigate,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { hasPermission } from '@/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth, RequirePermission } from './guards';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { moduleRoutes, navItemForPath, navItems, visibleNav } from './registry';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const UnderConstruction = lazy(() => import('@/components/shared/UnderConstruction'));

const lazyCache = new Map<string, LazyExoticComponent<ComponentType>>();
function lazyPage(key: string, load: () => Promise<{ default: ComponentType }>) {
  let C = lazyCache.get(key);
  if (!C) {
    C = lazy(load);
    lazyCache.set(key, C);
  }
  return C;
}

/** Repli : une sous-page d'un module non livré → « en construction », sinon 404. */
function Fallback() {
  const { pathname } = useLocation();
  const { session } = useAuth();
  const perms = session?.permissions ?? [];
  if (pathname === '/') {
    // Accueil par rôle : première entrée visible si le tableau de bord est interdit.
    const first = visibleNav(perms)[0];
    return first && first.path !== '/' ? (
      <Navigate to={first.path} replace />
    ) : (
      <UnderConstruction />
    );
  }
  const item = navItemForPath(pathname);
  if (!item) return <NotFoundPage />;
  if (item.permission && !hasPermission(perms, item.permission)) return <ForbiddenPage />;
  return <UnderConstruction />;
}

export function buildRoutes(): RouteObject[] {
  const children: RouteObject[] = moduleRoutes.map((r) => {
    const Page = lazyPage(r.path, r.load);
    const permission = r.permission ?? navItemForPath(r.path)?.permission;
    return {
      path: r.path,
      element: (
        <RequirePermission permission={permission}>
          <Page />
        </RequirePermission>
      ),
    };
  });
  // Entrées de menu sans page livrée : « Module en construction ».
  for (const item of navItems) {
    if (moduleRoutes.some((r) => r.path === item.path) || item.path === '/') continue;
    children.push({
      path: item.path,
      element: (
        <RequirePermission permission={item.permission}>
          <UnderConstruction />
        </RequirePermission>
      ),
    });
  }
  children.push({ path: '*', element: <Fallback /> });

  return [
    { path: '/connexion', element: <LoginPage /> },
    {
      path: '/',
      element: (
        <RequireAuth>
          <AppShell />
        </RequireAuth>
      ),
      children,
    },
  ];
}

/** Hash router dans Tauri (fichiers locaux), history router dans le navigateur. */
export function createAppRouter() {
  const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  return (inTauri ? createHashRouter : createBrowserRouter)(buildRoutes(), {
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  });
}
