import { useQuery } from '@tanstack/react-query';
import { useDataSource } from '@/data';
import { DEFAULT_VAT_RATE } from '@/lib/format';
import { DEFAULT_NUMBERING } from '../api/numbering';

export interface CompanyInfo {
  name: string;
  slogan: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  nif: string;
  rccm: string;
  logo_url: string | null;
}

export interface SalesSettings {
  company: CompanyInfo;
  vatRate: number;
  vatLabel: string;
  numbering: { quote: string; order: string; invoice: string; credit_note: string };
  reminderLevels: number[];
  /** false si les paramètres n'ont pas pu être lus (droits) : valeurs par défaut utilisées. */
  fromSettings: boolean;
}

export const DEFAULT_COMPANY: CompanyInfo = {
  name: 'Artech Marbrerie',
  slogan: "L'art de la pierre naturelle",
  address: 'Lomé',
  city: 'Lomé',
  country: 'Togo',
  phone: '',
  email: '',
  nif: 'À renseigner',
  rccm: 'À renseigner',
  logo_url: null,
};

export const DEFAULT_SALES_SETTINGS: SalesSettings = {
  company: DEFAULT_COMPANY,
  vatRate: DEFAULT_VAT_RATE,
  vatLabel: `TVA ${DEFAULT_VAT_RATE} %`,
  numbering: { ...DEFAULT_NUMBERING },
  reminderLevels: [7, 15, 30, 60],
  fromSettings: false,
};

/**
 * Paramètres utiles aux ventes (`company`, `tax`, `numbering`, `sales.reminders`).
 * La table `settings` est protégée par `system.settings.view` : pour les rôles qui ne
 * la lisent pas, on retombe sur les valeurs par défaut (TVA 18 %, formats DEV/CMD/FAC/AV).
 */
export function useSalesSettings(): SalesSettings {
  const ds = useDataSource();
  const q = useQuery({
    queryKey: ['settings', 'list', { scope: 'sales' }],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<SalesSettings> => {
      try {
        const rows = await ds
          .repo('settings')
          .list({ where: { key: ['company', 'tax', 'numbering', 'sales.reminders'] } });
        const get = (k: string) =>
          rows.find((r) => r.key === k)?.value as Record<string, unknown> | undefined;
        const tax = get('tax') as { vat_rate?: number; vat_label?: string } | undefined;
        const numbering = get('numbering') as Partial<SalesSettings['numbering']> | undefined;
        const reminders = get('sales.reminders') as { levels?: number[] } | undefined;
        const vatRate = typeof tax?.vat_rate === 'number' ? tax.vat_rate : DEFAULT_VAT_RATE;
        return {
          company: { ...DEFAULT_COMPANY, ...((get('company') as Partial<CompanyInfo>) ?? {}) },
          vatRate,
          vatLabel: tax?.vat_label ?? `TVA ${vatRate} %`,
          numbering: { ...DEFAULT_NUMBERING, ...(numbering ?? {}) },
          reminderLevels: reminders?.levels?.length ? reminders.levels : [7, 15, 30, 60],
          fromSettings: rows.length > 0,
        };
      } catch {
        return DEFAULT_SALES_SETTINGS;
      }
    },
  });
  return q.data ?? DEFAULT_SALES_SETTINGS;
}
