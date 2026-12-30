/**
 * Sélection de l'adaptateur de données.
 * - VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY présents → Supabase
 * - sinon → LOCAL (IndexedDB + seed de démonstration)
 * VITE_DATA_MODE=local|supabase force un mode.
 */
export type DataMode = 'local' | 'supabase';

export interface AppConfig {
  mode: DataMode;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
}

type EnvLike = Partial<
  Record<'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY' | 'VITE_DATA_MODE', string>
>;

export function readConfig(env: EnvLike = import.meta.env): AppConfig {
  const url = env.VITE_SUPABASE_URL?.trim() || null;
  const key = env.VITE_SUPABASE_ANON_KEY?.trim() || null;
  const forced = env.VITE_DATA_MODE?.trim();
  let mode: DataMode = url && key ? 'supabase' : 'local';
  if (forced === 'local') mode = 'local';
  if (forced === 'supabase' && url && key) mode = 'supabase';
  return { mode, supabaseUrl: url, supabaseAnonKey: key };
}
