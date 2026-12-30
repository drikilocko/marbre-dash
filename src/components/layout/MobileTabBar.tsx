import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { visibleNav } from '@/app/registry';
import { useAuth } from '@/auth/AuthContext';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/cn';
import { BrandMark } from './BrandMark';
import { NavigationList } from './Sidebar';

/** Barre d'onglets en bas (< 768 px) : 4 onglets prioritaires + « Plus ». */
export function MobileTabBar() {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const tabs = visibleNav(session?.permissions ?? [])
    .filter((i) => i.mobileTab !== undefined)
    .sort((a, b) => (a.mobileTab ?? 0) - (b.mobileTab ?? 0))
    .slice(0, 4);
  return (
    <>
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-foreground/[0.07] bg-background/85 backdrop-blur-xl md:hidden"
        aria-label="Navigation rapide"
      >
        <ul
          className="grid h-[var(--tabbar-height)]"
          style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <li key={t.id}>
                <NavLink
                  to={t.path}
                  end={t.path === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex h-full min-h-11 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground',
                      isActive && 'text-foreground [&_svg]:text-primary-ink',
                    )
                  }
                >
                  <Icon className="h-[22px] w-[22px]" />
                  <span className="max-w-full truncate px-1">{t.shortLabel ?? t.label}</span>
                </NavLink>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-full min-h-11 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground"
            >
              <Ellipsis className="h-[22px] w-[22px]" />
              Plus
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="pb-[calc(env(safe-area-inset-bottom)+16px)]">
          <SheetTitle className="sr-only">Tous les modules</SheetTitle>
          <SheetDescription className="sr-only">Navigation complète</SheetDescription>
          <BrandMark className="mb-2" />
          <NavigationList onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
