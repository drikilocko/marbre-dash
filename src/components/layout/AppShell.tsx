import { motion } from 'framer-motion';
import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/shared/States';
import { CommandPalette } from './CommandPalette';
import { KpiTicker } from './KpiTicker';
import { MobileTabBar } from './MobileTabBar';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

/**
 * Coque de l'application connectée :
 * sidebar (≥ 768 px) | barre supérieure + bandeau KPI + page | barre d'onglets (< 768 px).
 */
export function AppShell() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-control bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Aller au contenu
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <KpiTicker />
        <main
          id="contenu"
          className="flex-1 px-4 pb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom)+88px)] pt-5 md:px-6 md:pb-10 md:pt-6 2xl:px-10"
        >
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="mx-auto w-full max-w-[1600px]"
          >
            <Suspense fallback={<LoadingState rows={8} />}>
              <Outlet />
            </Suspense>
          </motion.div>
        </main>
      </div>
      <MobileTabBar />
      <CommandPalette />
    </div>
  );
}
