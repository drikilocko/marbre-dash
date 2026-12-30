import { createContext, useContext, type ReactNode } from 'react';
import type { DataRuntime } from './datasource';
import type { DataSource } from './repository';

const DataContext = createContext<DataRuntime | null>(null);

export function DataProvider({ runtime, children }: { runtime: DataRuntime; children: ReactNode }) {
  return <DataContext.Provider value={runtime}>{children}</DataContext.Provider>;
}

export function useDataRuntime(): DataRuntime {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useDataRuntime doit être utilisé dans <DataProvider>.');
  return ctx;
}

/** Source de données courante : `useDataSource().repo('clients').list()`. */
export function useDataSource(): DataSource {
  return useDataRuntime().source;
}
