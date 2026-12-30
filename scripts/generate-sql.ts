/**
 * Génère les migrations PostgreSQL / Supabase à partir des schémas Zod du domaine
 * (source unique de vérité : src/domain). Exécution : `pnpm db:sql`.
 *
 *   supabase/migrations/20261229000000_schema.sql          tables, index, triggers, RLS
 *   supabase/migrations/20261229000100_reference_data.sql   rôles, permissions, paramètres
 *   supabase/seed.sql                                       données de démonstration (dev)
 *
 * Ne modifiez pas les fichiers générés à la main : modifiez le domaine puis relancez.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { z } from 'zod';
import { DEFAULT_ROLES } from '../src/auth/rbac';
import { generateSeed } from '../src/data/seed/generate';
import { ENTITY_NAMES, entities, foreignKeysOf, type EntityName } from '../src/domain';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NON_AUDITED = new Set<EntityName>(['audit_logs', 'notifications']);

interface ZodDefLike {
  typeName: string;
  description?: string;
  innerType?: z.ZodTypeAny;
  schema?: z.ZodTypeAny;
  type?: z.ZodTypeAny;
  values?: readonly string[];
  checks?: { kind: string }[];
  defaultValue?: () => unknown;
}
const def = (t: z.ZodTypeAny) => t._def as ZodDefLike;

interface Column {
  name: string;
  type: string;
  nullable: boolean;
  default?: string;
  check?: string;
}

function q(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

function literal(value: unknown, type: string): string {
  if (value === null || value === undefined) return 'null';
  if (type === 'jsonb') return `${q(JSON.stringify(value))}::jsonb`;
  if (type.endsWith('[]')) {
    const arr = value as unknown[];
    if (!arr.length) return `'{}'::${type}`;
    return `array[${arr.map((v) => (typeof v === 'number' ? String(v) : q(String(v)))).join(', ')}]::${type}`;
  }
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return q(String(value));
}

function describeColumn(name: string, type: z.ZodTypeAny): Column {
  let cur = type;
  let nullable = false;
  let defaultValue: unknown = undefined;
  let hasDefault = false;
  let description: string | undefined;
  // Déballage nullable / optional / default / effects
  for (;;) {
    const d = def(cur);
    description ??= d.description;
    if (d.typeName === 'ZodNullable' || d.typeName === 'ZodOptional') {
      nullable = true;
      cur = d.innerType!;
    } else if (d.typeName === 'ZodDefault') {
      hasDefault = true;
      defaultValue = d.defaultValue!();
      cur = d.innerType!;
    } else if (d.typeName === 'ZodEffects') {
      cur = d.schema!;
    } else break;
  }
  const d = def(cur);
  description = d.description ?? description;
  let sqlType = 'text';
  let check: string | undefined;
  if (description?.startsWith('fk:')) sqlType = 'uuid';
  else if (description === 'money') sqlType = 'bigint';
  else if (description === 'mm') sqlType = 'integer';
  else if (description === 'date') sqlType = 'date';
  else if (description === 'timestamp') sqlType = 'timestamptz';
  else if (description === 'decimal') sqlType = 'numeric(14,4)';
  else if (description === 'json') sqlType = 'jsonb';
  else if (description === 'time') {
    sqlType = 'text';
    check = `${name} ~ '^[0-9]{2}:[0-9]{2}$'`;
  } else
    switch (d.typeName) {
      case 'ZodString':
        sqlType = d.checks?.some((c) => c.kind === 'uuid')
          ? 'uuid'
          : d.checks?.some((c) => c.kind === 'datetime')
            ? 'timestamptz'
            : 'text';
        break;
      case 'ZodNumber':
        sqlType = d.checks?.some((c) => c.kind === 'int') ? 'integer' : 'numeric(14,4)';
        break;
      case 'ZodBoolean':
        sqlType = 'boolean';
        break;
      case 'ZodEnum':
        sqlType = 'text';
        check = `${name} in (${d.values!.map(q).join(', ')})`;
        break;
      case 'ZodArray': {
        const inner = def(d.type!);
        if (inner.typeName === 'ZodString')
          sqlType = inner.checks?.some((c) => c.kind === 'uuid') ? 'uuid[]' : 'text[]';
        else if (inner.typeName === 'ZodEnum') sqlType = 'text[]';
        else if (inner.typeName === 'ZodNumber')
          sqlType = inner.checks?.some((c) => c.kind === 'int') ? 'integer[]' : 'numeric[]';
        else sqlType = 'jsonb';
        break;
      }
      default:
        sqlType = 'jsonb';
    }
  const col: Column = { name, type: sqlType, nullable };
  if (hasDefault && defaultValue !== null) col.default = literal(defaultValue, sqlType);
  if (check) col.check = nullable ? `${name} is null or ${check}` : check;
  return col;
}

function columnsOf(name: EntityName): Column[] {
  const shape = entities[name].input.shape as Record<string, z.ZodTypeAny>;
  return Object.entries(shape).map(([k, t]) => describeColumn(k, t));
}

/* --------------------------------- Schéma --------------------------------- */
function schemaSql(): string {
  const out: string[] = [];
  out.push(`-- ============================================================================
-- Artech Marbrerie — schéma PostgreSQL / Supabase
-- FICHIER GÉNÉRÉ par scripts/generate-sql.ts depuis src/domain : ne pas éditer.
-- Conventions : UUID, montants en ENTIERS FCFA (bigint), dimensions en mm,
-- created_at / updated_at / created_by / deleted_at, RLS par permission de rôle.
-- ============================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- Horodatage automatique ------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
`);

  // Tables
  for (const name of ENTITY_NAMES) {
    const cols = columnsOf(name);
    const lines = [
      name === 'users'
        ? '  id uuid primary key references auth.users (id) on delete cascade'
        : '  id uuid primary key default gen_random_uuid()',
      '  created_at timestamptz not null default now()',
      '  updated_at timestamptz not null default now()',
      '  created_by uuid default auth.uid()',
      '  deleted_at timestamptz',
      ...cols.map(
        (c) =>
          `  ${c.name} ${c.type}${c.nullable ? '' : ' not null'}${c.default ? ` default ${c.default}` : ''}${c.check ? ` check (${c.check})` : ''}`,
      ),
    ];
    out.push(
      `-- ${entities[name].label.many}\ncreate table if not exists public.${name} (\n${lines.join(',\n')}\n);`,
    );
    out.push(
      `comment on table public.${name} is ${q(`${entities[name].label.many} — ressource RBAC : ${entities[name].resource}`)};`,
    );
  }

  // Clés étrangères + index
  out.push('\n-- Clés étrangères et index ---------------------------------------------------');
  for (const name of ENTITY_NAMES) {
    out.push(
      `alter table public.${name} add constraint ${name}_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;`,
    );
    for (const [field, target] of Object.entries(foreignKeysOf(name))) {
      out.push(
        `alter table public.${name} add constraint ${name}_${field}_fkey foreign key (${field}) references public.${target} (id) on delete restrict;`,
      );
      out.push(`create index if not exists ${name}_${field}_idx on public.${name} (${field});`);
    }
    out.push(`create index if not exists ${name}_deleted_at_idx on public.${name} (deleted_at);`);
    out.push(`create index if not exists ${name}_updated_at_idx on public.${name} (updated_at);`);
    for (const idx of entities[name].indexes) {
      if (idx in foreignKeysOf(name)) continue;
      out.push(`create index if not exists ${name}_${idx}_idx on public.${name} (${idx});`);
    }
    for (const f of entities[name].search) {
      out.push(
        `create index if not exists ${name}_${f}_trgm_idx on public.${name} using gin (${f} gin_trgm_ops);`,
      );
    }
    for (const u of entities[name].unique) {
      const fields = u.split(',');
      out.push(
        `create unique index if not exists ${name}_${fields.join('_')}_key on public.${name} (${fields.join(', ')}) where deleted_at is null;`,
      );
    }
    out.push(
      `create trigger ${name}_set_updated_at before update on public.${name} for each row execute function public.set_updated_at();`,
    );
  }

  // RBAC
  out.push(`
-- RBAC ------------------------------------------------------------------------
-- Permissions du rôle de l'utilisateur connecté (security definer : pas de récursion RLS).
create or replace function public.current_permissions() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(r.permissions, '{}'::text[])
  from public.users u
  join public.roles r on r.id = u.role_id and r.deleted_at is null
  where u.id = auth.uid() and u.deleted_at is null and u.is_active
$$;

-- Même logique que src/auth/rbac.ts : '*', égalité, et joker 'module.*'.
create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from unnest(public.current_permissions()) as p
    where p = '*' or p = perm or (right(p, 2) = '.*' and starts_with(perm, left(p, length(p) - 1)))
  )
$$;

create or replace function public.current_role_id() returns uuid
language sql stable security definer set search_path = public as $$
  select role_id from public.users where id = auth.uid()
$$;

-- La suppression logique (deleted_at) exige la permission « delete » de la ressource.
create or replace function public.enforce_soft_delete() returns trigger
language plpgsql as $$
begin
  if (old.deleted_at is distinct from new.deleted_at) and not public.has_permission(tg_argv[0] || '.delete') then
    raise exception 'Suppression refusée (%.delete)', tg_argv[0] using errcode = '42501';
  end if;
  return new;
end $$;

-- Journal d'audit : qui, quoi, quand, ancienne et nouvelle valeur.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_action text;
  v_old jsonb;
  v_new jsonb;
  v_id uuid;
begin
  if tg_op = 'INSERT' then
    v_action := 'create'; v_new := to_jsonb(new); v_id := new.id;
  elsif tg_op = 'DELETE' then
    v_action := 'delete'; v_old := to_jsonb(old); v_id := old.id;
  else
    v_old := to_jsonb(old); v_new := to_jsonb(new); v_id := new.id;
    v_action := case
      when old.deleted_at is null and new.deleted_at is not null then 'delete'
      when old.deleted_at is not null and new.deleted_at is null then 'restore'
      else 'update' end;
  end if;
  insert into public.audit_logs (user_id, action, entity, entity_id, old_values, new_values, created_by)
  values (auth.uid(), v_action, tg_table_name, v_id, v_old, v_new, auth.uid());
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
`);

  // RLS par table
  out.push('-- Row Level Security --------------------------------------------------------');
  for (const name of ENTITY_NAMES) {
    const res = entities[name].resource;
    out.push(`alter table public.${name} enable row level security;`);
    if (name === 'notifications') {
      out.push(
        `create policy ${name}_select on public.${name} for select to authenticated using ((user_id is null or user_id = auth.uid()) and public.has_permission('notifications.view'));`,
      );
      out.push(
        `create policy ${name}_insert on public.${name} for insert to authenticated with check (public.has_permission('notifications.create'));`,
      );
      out.push(
        `create policy ${name}_update on public.${name} for update to authenticated using (user_id is null or user_id = auth.uid()) with check (public.has_permission('notifications.update'));`,
      );
      out.push(
        `create policy ${name}_delete on public.${name} for delete to authenticated using (public.has_permission('notifications.delete'));`,
      );
      continue;
    }
    const selfClause =
      name === 'users'
        ? ' or id = auth.uid()'
        : name === 'roles'
          ? ' or id = public.current_role_id()'
          : name === 'settings'
            ? ' or true'
            : '';
    out.push(
      `create policy ${name}_select on public.${name} for select to authenticated using (public.has_permission('${res}.view')${selfClause});`,
    );
    if (name === 'audit_logs') continue; // écrit uniquement par le trigger (security definer)
    out.push(
      `create policy ${name}_insert on public.${name} for insert to authenticated with check (public.has_permission('${res}.create'));`,
    );
    out.push(
      `create policy ${name}_update on public.${name} for update to authenticated using (public.has_permission('${res}.update')${name === 'users' ? ' or id = auth.uid()' : ''}) with check (public.has_permission('${res}.update')${name === 'users' ? ' or id = auth.uid()' : ''});`,
    );
    out.push(
      `create policy ${name}_delete on public.${name} for delete to authenticated using (public.has_permission('${res}.delete'));`,
    );
    out.push(
      `create trigger ${name}_soft_delete before update of deleted_at on public.${name} for each row execute function public.enforce_soft_delete('${res}');`,
    );
    if (!NON_AUDITED.has(name)) {
      out.push(
        `create trigger ${name}_audit after insert or update or delete on public.${name} for each row execute function public.audit_row();`,
      );
    }
  }
  out.push(`
-- Un utilisateur ne peut pas changer lui-même son rôle.
create or replace function public.protect_user_role() returns trigger
language plpgsql as $$
begin
  if new.role_id is distinct from old.role_id and not public.has_permission('system.users.update') then
    raise exception 'Changement de rôle refusé' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger users_protect_role before update of role_id on public.users for each row execute function public.protect_user_role();

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
`);
  return out.join('\n');
}

/* ------------------------------ Insertion SQL ------------------------------ */
function insertSql(
  name: EntityName,
  rows: Record<string, unknown>[],
  nullUserFks: boolean,
): string {
  if (!rows.length) return '';
  const cols = columnsOf(name);
  const fks = foreignKeysOf(name);
  const all = [
    'id',
    'created_at',
    'updated_at',
    'created_by',
    'deleted_at',
    ...cols.map((c) => c.name),
  ];
  const typeOf = (c: string) =>
    c === 'id' || c === 'created_by'
      ? 'uuid'
      : c.endsWith('_at') && !cols.some((x) => x.name === c)
        ? 'timestamptz'
        : (cols.find((x) => x.name === c)?.type ?? 'text');
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const values = rows.slice(i, i + 200).map((r) => {
      const vals = all.map((c) => {
        let v = r[c];
        if (nullUserFks && (c === 'created_by' || fks[c] === 'users')) v = null;
        return literal(v, typeOf(c));
      });
      return `  (${vals.join(', ')})`;
    });
    chunks.push(
      `insert into public.${name} (${all.join(', ')}) values\n${values.join(',\n')}\non conflict (id) do nothing;`,
    );
  }
  return chunks.join('\n');
}

function referenceSql(): string {
  const data = generateSeed({ ref: new Date('2026-12-29T08:00:00Z') });
  const roleRows = DEFAULT_ROLES.map((r) => data.roles.find((x) => x.code === r.code)!);
  return [
    `-- Données de référence : rôles par défaut, catalogue des permissions, paramètres société.
-- FICHIER GÉNÉRÉ par scripts/generate-sql.ts.
-- Rôles : Administrateur, Comptable, Secrétaire (d'autres rôles peuvent être ajoutés ensuite).`,
    insertSql('roles', roleRows as unknown as Record<string, unknown>[], true),
    insertSql('permissions', data.permissions as unknown as Record<string, unknown>[], true),
    insertSql('settings', data.settings as unknown as Record<string, unknown>[], true),
    `
-- Création d'un profil applicatif quand un compte Supabase Auth est créé.
-- Le rôle est lu dans raw_user_meta_data->>'role' (admin | comptable | secretaire), Secrétaire par défaut.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role uuid;
begin
  select id into v_role from public.roles
  where code = coalesce(new.raw_user_meta_data->>'role', 'secretaire') and deleted_at is null;
  insert into public.users (id, email, full_name, role_id, is_active)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), v_role, true)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();
`,
  ].join('\n\n');
}

function demoSeedSql(): string {
  const data = generateSeed();
  const skip = new Set<EntityName>(['roles', 'permissions', 'settings', 'users', 'audit_logs']);
  const parts = [
    `-- Données de DÉMONSTRATION (développement uniquement) — générées par scripts/generate-sql.ts.
-- Les références vers des utilisateurs sont mises à NULL (les comptes se créent via Supabase Auth).
set session_replication_role = replica; -- désactive triggers et contrôles FK pendant le chargement
`,
  ];
  for (const name of ENTITY_NAMES) {
    if (skip.has(name)) continue;
    parts.push(`-- ${entities[name].label.many}`);
    parts.push(insertSql(name, data[name] as unknown as Record<string, unknown>[], true));
  }
  parts.push('set session_replication_role = origin;');
  return parts.join('\n');
}

function write(rel: string, content: string) {
  const p = resolve(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${content.trim()}\n`, 'utf8');
  console.warn(`écrit : ${rel} (${Math.round(content.length / 1024)} Ko)`);
}

write('supabase/migrations/20261229000000_schema.sql', schemaSql());
write('supabase/migrations/20261229000100_reference_data.sql', referenceSql());
write('supabase/seed.sql', demoSeedSql());
