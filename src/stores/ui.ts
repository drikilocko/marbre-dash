import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PeriodKey } from '@/lib/period';

export type Theme = 'dark' | 'light';

interface UiState {
  theme: Theme;
  sidebarCollapsed: boolean;
  period: PeriodKey;
  commandOpen: boolean;
  /** Mode simple / expert : les champs avancés restent masqués en mode simple. */
  expertMode: boolean;
  setTheme(theme: Theme): void;
  toggleTheme(): void;
  toggleSidebar(): void;
  setPeriod(period: PeriodKey): void;
  setCommandOpen(open: boolean): void;
  setExpertMode(v: boolean): void;
}

/** État d'interface global (persisté : thème, sidebar, période, mode expert). */
export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      sidebarCollapsed: false,
      period: 'month',
      commandOpen: false,
      expertMode: false,
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setPeriod: (period) => set({ period }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      setExpertMode: (expertMode) => set({ expertMode }),
    }),
    {
      name: 'artech.ui',
      partialize: (s) => ({
        theme: s.theme,
        sidebarCollapsed: s.sidebarCollapsed,
        period: s.period,
        expertMode: s.expertMode,
      }),
    },
  ),
);

/** Applique le thème sur <html>. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#0B0C0F' : '#F6F3EE');
}
