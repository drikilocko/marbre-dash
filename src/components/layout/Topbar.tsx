import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/ui';
import { BrandMark } from './BrandMark';
import { Breadcrumbs } from './Breadcrumbs';
import { NotificationsMenu } from './NotificationsMenu';
import { PeriodSelector } from './PeriodSelector';
import { UserMenu } from './UserMenu';

export function Topbar() {
  const openCommand = useUiStore((s) => s.setCommandOpen);
  return (
    <header className="sticky top-0 z-20 bg-background/60 backdrop-blur-xl">
      <div className="flex h-[var(--topbar-height)] items-center gap-3 px-4 md:px-6">
        <BrandMark collapsed className="md:hidden" />
        <Breadcrumbs />
        <div className="ml-auto flex items-center gap-1 md:gap-1.5">
          <button
            type="button"
            onClick={() => openCommand(true)}
            className="hidden h-10 w-64 items-center gap-2.5 rounded-full border border-foreground/[0.07] bg-foreground/[0.04] pl-4 pr-1.5 text-sm text-muted-foreground transition-colors hover:border-foreground/15 hover:bg-foreground/[0.06] lg:flex xl:w-72"
          >
            <Search className="h-4 w-4 stroke-[1.8]" />
            <span className="flex-1 text-left">Rechercher…</span>
            <kbd className="rounded-full border border-foreground/10 bg-foreground/[0.05] px-2 py-0.5 font-sans text-[11px] text-muted-foreground">
              Ctrl K
            </kbd>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => openCommand(true)}
            aria-label="Rechercher"
          >
            <Search className="!h-5 !w-5" />
          </Button>
          <PeriodSelector className="hidden rounded-full border-foreground/[0.07] bg-foreground/[0.03] text-muted-foreground hover:text-foreground md:inline-flex" />
          <NotificationsMenu />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
