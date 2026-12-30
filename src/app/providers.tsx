import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { AuthProvider } from '@/auth/AuthContext';
import { ConfirmProvider } from '@/components/shared/ConfirmDialog';
import { Toaster } from '@/components/shared/Toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DataProvider } from '@/data/DataContext';
import { getDataRuntime, type DataRuntime } from '@/data/datasource';
import { isRepositoryError } from '@/data/repository';
import { applyTheme, useUiStore } from '@/stores/ui';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) =>
          !(
            isRepositoryError(error) &&
            ['forbidden', 'not_found', 'validation'].includes(error.code)
          ) && count < 2,
      },
    },
  });
}

function ThemeSync() {
  const theme = useUiStore((s) => s.theme);
  useEffect(() => applyTheme(theme), [theme]);
  return null;
}

/** Tous les fournisseurs globaux de l'application. */
export function AppProviders({
  children,
  runtime,
  queryClient,
}: {
  children: ReactNode;
  runtime?: DataRuntime;
  queryClient?: QueryClient;
}) {
  const [qc] = useState(() => queryClient ?? createQueryClient());
  const [rt] = useState(() => runtime ?? getDataRuntime());
  return (
    <QueryClientProvider client={qc}>
      <DataProvider runtime={rt}>
        <AuthProvider>
          <TooltipProvider delayDuration={300}>
            <ConfirmProvider>
              <ThemeSync />
              {children}
              <Toaster />
            </ConfirmProvider>
          </TooltipProvider>
        </AuthProvider>
      </DataProvider>
    </QueryClientProvider>
  );
}
