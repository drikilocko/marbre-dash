import { ChevronLeft, ChevronRight, LifeBuoy } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { groupBySection, visibleNav, type NavItem } from '@/app/registry';
import { useAuth } from '@/auth/AuthContext';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import { LOCALE, TIMEZONE } from '@/lib/format';
import { useUiStore } from '@/stores/ui';
import { BrandMark } from './BrandMark';

/** Entrées épinglées en bas de la sidebar (comme « Paramètres » dans la maquette). */
const PINNED_BOTTOM = new Set(['system.settings']);
/** Entrées marquées « Beta ». */
const BETA = new Set(['reports.analytics']);

const itemBase =
  'group relative flex min-h-11 items-center gap-3 rounded-[12px] border border-transparent px-3 text-[13.5px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground';

function SquareBadge({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span
      className="num ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-foreground/10 bg-foreground/[0.07] px-1 text-[11px] font-semibold text-foreground/90"
      aria-label={label}
    >
      {children}
    </span>
  );
}

function NavBadge({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const useBadge = item.useBadge!;
  const count = useBadge();
  if (!count) return null;
  return collapsed ? (
    <span
      className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary"
      aria-label={`${count}`}
    />
  ) : (
    <SquareBadge>{count > 99 ? '99+' : count}</SquareBadge>
  );
}

function NavEntry({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(itemBase, collapsed && 'justify-center px-0', isActive && 'nav-active text-foreground')
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn(
              'h-[18px] w-[18px] shrink-0 stroke-[1.6]',
              isActive ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground',
            )}
          />
          {!collapsed && <span className="truncate">{item.label}</span>}
          {!collapsed && BETA.has(item.id) && (
            <span className="rounded-full border border-foreground/10 bg-foreground/[0.08] px-2 py-0.5 text-[10px] font-medium text-foreground/80">
              Beta
            </span>
          )}
          {item.useBadge && <NavBadge item={item} collapsed={collapsed} />}
          {isActive && (
            <span
              aria-hidden
              className={cn(
                'absolute top-1/2 h-3.5 w-[3px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary)/0.7)]',
                collapsed ? 'right-1' : 'right-2.5',
                item.useBadge && !collapsed && 'hidden',
              )}
            />
          )}
        </>
      )}
    </NavLink>
  );
  return collapsed ? (
    <Tooltip label={item.label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function SectionTitle({ label, collapsed }: { label: string; collapsed: boolean }) {
  return !collapsed ? (
    <div className="px-3 pb-1.5 text-[11.5px] font-medium text-muted-foreground/60">{label}</div>
  ) : (
    <div className="mx-auto mb-1 h-px w-6 bg-foreground/10" />
  );
}

function Groups({
  items,
  collapsed,
  onNavigate,
}: {
  items: NavItem[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <>
      {groupBySection(items).map((g) => (
        <div key={g.id} className="flex flex-col gap-0.5">
          <SectionTitle label={g.label} collapsed={collapsed} />
          {g.items.map((item) => (
            <NavEntry key={item.id} item={item} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </>
  );
}

/** Contenu de navigation (réutilisé par le tiroir « Plus » sur mobile). */
export function NavigationList({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { session } = useAuth();
  return (
    <nav className="flex flex-col gap-5" aria-label="Navigation principale">
      <Groups
        items={visibleNav(session?.permissions ?? [])}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
    </nav>
  );
}

const lastLoginFmt = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: TIMEZONE,
});

function Welcome() {
  const { session } = useAuth();
  if (!session) return null;
  const first = session.user.full_name.split(' ')[0];
  const last = session.user.last_login_at;
  return (
    <div className="mx-4 border-y border-foreground/[0.07] py-5">
      <div className="font-display text-[26px] font-semibold leading-[1.12] tracking-tight text-foreground">
        Bon retour,
        <br />
        <span className="block truncate">{first}</span>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {last
          ? `Dernière connexion : ${lastLoginFmt.format(new Date(last))}`
          : 'Première connexion'}
        <span className="text-muted-foreground/60"> · {session.role.name}</span>
      </div>
    </div>
  );
}

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggle = useUiStore((s) => s.toggleSidebar);
  const openCommand = useUiStore((s) => s.setCommandOpen);
  const { session } = useAuth();
  const items = visibleNav(session?.permissions ?? []);
  const main = items.filter((i) => !PINNED_BOTTOM.has(i.id));
  const pinned = items.filter((i) => PINNED_BOTTOM.has(i.id));

  const toggleBtn = (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-foreground/10 bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
      aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
    >
      {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
    </button>
  );

  const support = (
    <button
      type="button"
      onClick={() => openCommand(true)}
      className={cn(itemBase, 'w-full', collapsed && 'justify-center px-0')}
      aria-label="Support et recherche (Ctrl K)"
    >
      <LifeBuoy className="h-[18px] w-[18px] shrink-0 stroke-[1.6]" />
      {!collapsed && <span className="truncate">Support</span>}
      {!collapsed && <SquareBadge>K</SquareBadge>}
    </button>
  );

  return (
    <aside
      className={cn(
        'sidebar-panel sticky top-2 z-30 my-2 ml-2 hidden h-[calc(100dvh-1rem)] shrink-0 flex-col overflow-hidden rounded-[20px] transition-[width] duration-200 md:flex',
        collapsed ? 'w-[var(--sidebar-collapsed)]' : 'w-[var(--sidebar-width)]',
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 px-4 pb-4 pt-4',
          collapsed && 'flex-col justify-center px-0',
        )}
      >
        <BrandMark collapsed={collapsed} />
        {toggleBtn}
      </div>

      {!collapsed && <Welcome />}

      <nav className="flex min-h-0 flex-1 flex-col" aria-label="Navigation principale">
        <div
          className={cn(
            'scrollbar-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pb-4 pt-5',
            collapsed ? 'px-2' : 'px-3',
          )}
        >
          <Groups items={main} collapsed={collapsed} />
        </div>
        <div
          className={cn(
            'flex shrink-0 flex-col gap-0.5 border-t border-foreground/[0.07] py-3',
            collapsed ? 'px-2' : 'px-3',
          )}
        >
          {collapsed ? (
            <Tooltip label="Support" side="right">
              {support}
            </Tooltip>
          ) : (
            support
          )}
          {pinned.map((item) => (
            <NavEntry key={item.id} item={item} collapsed={collapsed} />
          ))}
        </div>
      </nav>
    </aside>
  );
}
