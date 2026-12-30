import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { usePermissions } from '@/auth';
import { useDataSource } from '@/data';
import { useList } from '@/data/hooks';
import { mergeMapping, syscohadaMappingSchema, type SyscohadaMapping } from '../api/syscohada';

export const MAPPING_SETTING_KEY = 'finance.syscohada';
const LOCAL_KEY = 'artech.finance.syscohada';

function readLocal(): unknown {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Tableau de correspondance SYSCOHADA paramétrable.
 * Stockage : paramètre partagé `finance.syscohada` (table settings) quand le rôle peut
 * l'écrire ; sinon, enregistrement sur ce poste (localStorage) en attendant.
 */
export function useSyscohadaMapping() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const canReadSettings = can('system.settings.view');
  const settings = useList('settings', { where: { key: MAPPING_SETTING_KEY } }, { enabled: canReadSettings });
  const [localVersion, setLocalVersion] = useState(0);
  const row = settings.data?.[0];

  const mapping = useMemo<SyscohadaMapping>(() => {
    void localVersion;
    return mergeMapping(row?.value ?? readLocal());
  }, [row, localVersion]);

  const shared = !!row || can('system.settings.create');
  const save = useCallback(
    async (next: SyscohadaMapping): Promise<'partage' | 'poste'> => {
      const value = syscohadaMappingSchema.parse(next);
      if (row && can('system.settings.update')) {
        await ds.repo('settings').update(row.id, { value });
        await qc.invalidateQueries({ queryKey: ['settings'] });
        return 'partage';
      }
      if (!row && can('system.settings.create')) {
        await ds.repo('settings').create({
          key: MAPPING_SETTING_KEY,
          value,
          description: 'Correspondance des comptes SYSCOHADA pour l’export comptable',
        });
        await qc.invalidateQueries({ queryKey: ['settings'] });
        return 'partage';
      }
      localStorage.setItem(LOCAL_KEY, JSON.stringify(value));
      setLocalVersion((v) => v + 1);
      return 'poste';
    },
    [row, can, ds, qc],
  );

  return { mapping, save, shared, loading: canReadSettings && settings.isPending };
}
