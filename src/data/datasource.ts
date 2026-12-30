import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readConfig, type AppConfig } from './config';
import { ArtechDexie } from './local/db';
import { LocalDataSource } from './local/localRepository';
import type { DataSource } from './repository';
import { SupabaseDataSource } from './supabase/supabaseRepository';

export interface DataRuntime {
  config: AppConfig;
  source: DataSource;
  /** Présent en mode local. */
  db: ArtechDexie | null;
  /** Présent en mode Supabase. */
  supabase: SupabaseClient | null;
}

let runtime: DataRuntime | null = null;

/** Crée (une seule fois) la source de données selon la configuration. */
export function getDataRuntime(config: AppConfig = readConfig()): DataRuntime {
  if (runtime) return runtime;
  if (config.mode === 'supabase' && config.supabaseUrl && config.supabaseAnonKey) {
    const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'artech.supabase.auth' },
    });
    runtime = { config, source: new SupabaseDataSource(supabase), db: null, supabase };
  } else {
    const db = new ArtechDexie();
    runtime = { config, source: new LocalDataSource(db), db, supabase: null };
  }
  return runtime;
}

/** Réservé aux tests. */
export function resetDataRuntime(): void {
  runtime = null;
}
