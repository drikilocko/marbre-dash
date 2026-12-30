import type { SupabaseClient } from '@supabase/supabase-js';
import type { Role, User } from '@/domain';
import type { ArtechDexie } from '@/data/local/db';
import { RepositoryError } from '@/data/repository';

/** Utilisateur connecté, avec son rôle et ses permissions résolues. */
export interface SessionUser {
  user: User;
  role: Role;
  permissions: string[];
}

export interface AuthService {
  readonly kind: 'local' | 'supabase';
  signIn(email: string, password: string): Promise<SessionUser>;
  signOut(): Promise<void>;
  /** Restaure la session gardée en local (fonctionne hors ligne). */
  restore(): Promise<SessionUser | null>;
}

/** Mot de passe des comptes de DÉMONSTRATION (mode local uniquement). */
export const DEMO_PASSWORD = 'artech2026';
const SESSION_KEY = 'artech.session';

function invalid(): RepositoryError {
  return new RepositoryError('forbidden', 'E-mail ou mot de passe incorrect.');
}

/* ------------------------------- Mode local ------------------------------- */
export class LocalAuthService implements AuthService {
  readonly kind = 'local' as const;
  constructor(
    private readonly db: ArtechDexie,
    private readonly storage: Storage = window.localStorage,
  ) {}

  private async resolve(userId: string): Promise<SessionUser | null> {
    const user = (await this.db.store('users').get(userId)) as User | undefined;
    if (!user || user.deleted_at || !user.is_active) return null;
    const role = (await this.db.store('roles').get(user.role_id)) as Role | undefined;
    if (!role) return null;
    return { user, role, permissions: role.permissions };
  }

  async signIn(email: string, password: string): Promise<SessionUser> {
    const normalized = email.trim().toLowerCase();
    const users = (await this.db
      .store('users')
      .where('email')
      .equals(normalized)
      .toArray()) as User[];
    const user = users.find((u) => !u.deleted_at && u.is_active);
    if (!user || password !== DEMO_PASSWORD) throw invalid();
    const now = new Date().toISOString();
    await this.db.store('users').update(user.id, { last_login_at: now });
    const session = await this.resolve(user.id);
    if (!session) throw invalid();
    // La « dernière connexion » affichée est la précédente.
    session.user = { ...session.user, last_login_at: user.last_login_at ?? now };
    this.storage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, at: now }));
    return session;
  }

  async signOut(): Promise<void> {
    this.storage.removeItem(SESSION_KEY);
  }

  async restore(): Promise<SessionUser | null> {
    const raw = this.storage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      const { userId } = JSON.parse(raw) as { userId: string };
      return await this.resolve(userId);
    } catch {
      return null;
    }
  }
}

/* ------------------------------ Mode Supabase ------------------------------ */
export class SupabaseAuthService implements AuthService {
  readonly kind = 'supabase' as const;
  constructor(private readonly client: SupabaseClient) {}

  private async resolve(authUserId: string): Promise<SessionUser | null> {
    const { data: user, error } = await this.client
      .from('users')
      .select('*')
      .eq('id', authUserId)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !user) return null;
    const { data: role } = await this.client
      .from('roles')
      .select('*')
      .eq('id', (user as User).role_id)
      .maybeSingle();
    if (!role) return null;
    return { user: user as User, role: role as Role, permissions: (role as Role).permissions };
  }

  async signIn(email: string, password: string): Promise<SessionUser> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) throw invalid();
    const session = await this.resolve(data.user.id);
    if (!session) {
      await this.client.auth.signOut();
      throw new RepositoryError(
        'forbidden',
        "Compte sans profil ou désactivé : contactez l'administrateur.",
      );
    }
    await this.client
      .from('users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', data.user.id);
    return session;
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  async restore(): Promise<SessionUser | null> {
    const { data } = await this.client.auth.getSession();
    const id = data.session?.user.id;
    return id ? this.resolve(id) : null;
  }
}
