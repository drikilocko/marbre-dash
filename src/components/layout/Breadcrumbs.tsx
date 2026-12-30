import { Home } from 'lucide-react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { moduleRoutes, navItemForPath, sectionLabel } from '@/app/registry';

const Sep = () => <span className="text-muted-foreground/40">/</span>;

/** Fil d'Ariane : [maison] Section / Entrée de menu / Sous-page (le dernier élément en clair). */
export function Breadcrumbs() {
  const { pathname } = useLocation();
  const item = navItemForPath(pathname);
  const route = moduleRoutes.find((r) => matchPath({ path: r.path, end: true }, pathname));
  const sub = route?.title && route.path !== item?.path ? route.title : null;
  return (
    <nav aria-label="Fil d'Ariane" className="hidden min-w-0 items-center gap-2 text-sm md:flex">
      <Link
        to="/"
        aria-label="Accueil"
        className="mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <Home className="h-[18px] w-[18px] stroke-[1.6]" />
      </Link>
      {item ? (
        <>
          <span className="shrink-0 text-muted-foreground">{sectionLabel(item.section)}</span>
          <Sep />
          {sub ? (
            <>
              <Link
                to={item.path}
                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
              <Sep />
              <span className="truncate font-medium text-foreground">{sub}</span>
            </>
          ) : (
            <span className="truncate font-medium text-foreground">{item.label}</span>
          )}
        </>
      ) : (
        <span className="font-medium text-foreground">Artech Marbrerie</span>
      )}
    </nav>
  );
}
