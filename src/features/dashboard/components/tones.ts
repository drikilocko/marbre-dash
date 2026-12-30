import type { KpiTone } from '../hooks/kpiCards';

/** Classes Tailwind littérales par accent (le JIT doit les voir en entier). */
export const TONE_CLASSES: Record<KpiTone, { tile: string; bar: string; text: string }> = {
  1: {
    tile: 'bg-chart-1/15 text-chart-1 ring-chart-1/25',
    bar: 'bg-chart-1',
    text: 'text-chart-1',
  },
  2: {
    tile: 'bg-chart-2/15 text-chart-2 ring-chart-2/25',
    bar: 'bg-chart-2',
    text: 'text-chart-2',
  },
  3: {
    tile: 'bg-chart-3/15 text-chart-3 ring-chart-3/25',
    bar: 'bg-chart-3',
    text: 'text-chart-3',
  },
  4: {
    tile: 'bg-chart-4/15 text-chart-4 ring-chart-4/25',
    bar: 'bg-chart-4',
    text: 'text-chart-4',
  },
  5: {
    tile: 'bg-chart-5/15 text-chart-5 ring-chart-5/25',
    bar: 'bg-chart-5',
    text: 'text-chart-5',
  },
  6: {
    tile: 'bg-chart-6/15 text-chart-6 ring-chart-6/25',
    bar: 'bg-chart-6',
    text: 'text-chart-6',
  },
};

/** Couleur CSS d'une série de graphique (jeton du design system). */
export const chartColor = (i: number) => `hsl(var(--chart-${(i % 6) + 1}))`;
