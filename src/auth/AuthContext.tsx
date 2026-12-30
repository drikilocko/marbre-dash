import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useDataRuntime } from '@/data/DataContext';
import { ensureLocalSeed } from '@/data/seed';
import {
  LocalAuthService,
  SupabaseAuthService,
  type AuthService,
  type SessionUser,
} from './authService';

type Status = 'booting' | 'anonymous' | 'authenticated';

export interface AuthContextValue {
  status: Status;
  session: SessionUser | null;
  service: AuthService;
  signIn(email: string, password: string): Promise<SessionUser>;
  signOut(reason?: 'manual' | 'idle'): Promise<void>;
  /** Raison de la dernière déconnexion (affichée sur l'écran de connexion). */
  lastSignOutReason: 'manual' | 'idle' | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Verrouillage de session après inactivité (minutes). */
const IDLE_MINUTES = 15;

export function AuthProvider({ children }: { children: ReactNode }) {
  const runtime = useDataRuntime();
  const queryClient = useQueryClient();
  const service = useMemo<AuthService>(
    () =>
      runtime.db ? new LocalAuthService(runtime.db) : new SupabaseAuthService(runtime.supabase!),
    [runtime],
  );
  const [status, setStatus] = useState<Status>('booting');
  const [session, setSession] = useState<SessionUser | null>(null);
  const [lastSignOutReason, setReason] = useState<'manual' | 'idle' | null>(null);

  const apply = useCallback(
    (s: SessionUser | null) => {
      runtime.source.setActor(s ? { userId: s.user.id, permissions: s.permissions } : null);
      setSession(s);
      setStatus(s ? 'authenticated' : 'anonymous');
    },
    [runtime],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (runtime.db) await ensureLocalSeed(runtime.db);
      const restored = await service.restore();
      if (!cancelled) apply(restored);
    })().catch(() => !cancelled && apply(null));
    return () => {
      cancelled = true;
    };
  }, [runtime, service, apply]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const s = await service.signIn(email, password);
      queryClient.clear();
      setReason(null);
      apply(s);
      return s;
    },
    [service, apply, queryClient],
  );

  const signOut = useCallback(
    async (reason: 'manual' | 'idle' = 'manual') => {
      await service.signOut();
      queryClient.clear();
      setReason(reason);
      apply(null);
    },
    [service, apply, queryClient],
  );

  // Verrouillage après inactivité
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (status !== 'authenticated') return;
    const reset = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void signOut('idle'), IDLE_MINUTES * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      window.clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [status, signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, session, service, signIn, signOut, lastSignOutReason }),
    [status, session, service, signIn, signOut, lastSignOutReason],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return ctx;
}

/** Utilisateur connecté (lève une erreur si personne n'est connecté). */
export function useSession(): SessionUser {
  const { session } = useAuth();
  if (!session) throw new Error('Aucun utilisateur connecté.');
  return session;
}
