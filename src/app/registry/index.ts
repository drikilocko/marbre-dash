import { hasPermission } from '@/auth/rbac';
import {
  SECTIONS,
  type CommandAction,
  type ModuleManifest,
  type ModuleRoute,
  type NavItem,
  type SectionId,
} from './types';

export * from './types';

/**
 * REGISTRE DES MODULES — découverte automatique.
 * Chaque dossier `src/features/<module>/` exporte par défaut un `manifest.ts`.
 * Aucun fichier partagé à modifier pour ajouter un module : pas de conflit entre agents.
 */
const found = import.meta.glob<{ default: ModuleManifest }>('../../features/*/manifest.ts', {
  eager: true,
});

export function collectManifests(
  modules: Record<string, { default: ModuleManifest }> = found,
): ModuleManifest[] {
  const list = Object.values(modules).map((m) => m.default);
  const ids = new Set<string>();
  const paths = new Map<string, string>();
  for (const m of list) {
    for (const n of m.nav) {
      if (ids.has(n.id)) console.warn(`[registre] entrée de menu en double : ${n.id}`);
      ids.add(n.id);
    }
    for (const r of m.routes) {
      const owner = paths.get(r.path);
      if (owner && owner !== m.id)
        console.warn(`[registre] route ${r.path} déclarée par ${owner} et ${m.id}`);
      paths.set(r.path, m.id);
    }
  }
  return list.sort((a, b) => a.id.localeCompare(b.id));
}

export const manifests: ModuleManifest[] = collectManifests();

export const navItems: NavItem[] = manifests
  .flatMap((m) => m.nav)
  .sort(
    (a, b) =>
      SECTIONS.findIndex((s) => s.id === a.section) -
        SECTIONS.findIndex((s) => s.id === b.section) || a.order - b.order,
  );

export const moduleRoutes: ModuleRoute[] = manifests.flatMap((m) => m.routes);
export const commandActions: CommandAction[] = manifests.flatMap((m) => m.commands ?? []);

export function visibleNav(permissions: readonly string[], items: NavItem[] = navItems): NavItem[] {
  return items.filter((i) => !i.permission || hasPermission(permissions, i.permission));
}

export function groupBySection(
  items: NavItem[],
): { id: SectionId; label: string; items: NavItem[] }[] {
  return SECTIONS.map((s) => ({ ...s, items: items.filter((i) => i.section === s.id) })).filter(
    (g) => g.items.length > 0,
  );
}

/** Entrée de menu correspondant à un chemin (la plus spécifique). */
export function navItemForPath(pathname: string, items: NavItem[] = navItems): NavItem | undefined {
  return [...items]
    .filter((i) =>
      i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(`${i.path}/`),
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
}

export function sectionLabel(id: SectionId): string {
  return SECTIONS.find((s) => s.id === id)?.label ?? '';
}
