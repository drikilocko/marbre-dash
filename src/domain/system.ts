import { z } from 'zod';
import { defineEntity, zFk, zId, zInt, zJson, zText, zTimestamp } from './common';

export const roles = defineEntity({
  table: 'roles',
  label: { one: 'Rôle', many: 'Rôles' },
  resource: 'system.roles',
  shape: {
    code: zText().min(2),
    name: zText().min(2),
    description: zText().nullable(),
    permissions: z.array(z.string()),
    is_system: z.boolean().default(false),
  },
  search: ['code', 'name'],
  unique: ['code'],
});

export const permissions = defineEntity({
  table: 'permissions',
  label: { one: 'Permission', many: 'Permissions' },
  resource: 'system.roles',
  shape: {
    code: zText(),
    module: zText(),
    action: zText(),
    label: zText(),
  },
  search: ['code', 'label'],
  unique: ['code'],
});

export const users = defineEntity({
  table: 'users',
  label: { one: 'Utilisateur', many: 'Utilisateurs' },
  resource: 'system.users',
  shape: {
    email: z.string().email(),
    full_name: zText().min(2),
    role_id: zFk('roles'),
    employee_id: zFk('employees').nullable(),
    phone: zText().nullable(),
    avatar_url: zText().nullable(),
    is_active: z.boolean().default(true),
    last_login_at: zTimestamp().nullable(),
  },
  search: ['email', 'full_name'],
  unique: ['email'],
});

export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'restore',
  'login',
  'logout',
  'export',
] as const;

export const auditLogs = defineEntity({
  table: 'audit_logs',
  label: { one: "Entrée d'audit", many: "Journal d'audit" },
  resource: 'system.audit',
  shape: {
    user_id: zFk('users').nullable(),
    action: z.enum(AUDIT_ACTIONS),
    entity: zText(),
    entity_id: zId().nullable(),
    old_values: zJson().nullable(),
    new_values: zJson().nullable(),
  },
  indexes: ['entity', 'entity_id', 'created_at'],
});

export const settings = defineEntity({
  table: 'settings',
  label: { one: 'Paramètre', many: 'Paramètres' },
  resource: 'system.settings',
  shape: {
    key: zText(),
    value: zJson(),
    description: zText().nullable(),
  },
  unique: ['key'],
});

export const NOTIFICATION_LEVELS = ['info', 'success', 'warning', 'danger'] as const;

export const notifications = defineEntity({
  table: 'notifications',
  label: { one: 'Notification', many: 'Notifications' },
  resource: 'notifications',
  shape: {
    user_id: zFk('users').nullable(),
    title: zText(),
    body: zText().nullable(),
    level: z.enum(NOTIFICATION_LEVELS).default('info'),
    link: zText().nullable(),
    entity: zText().nullable(),
    entity_id: zId().nullable(),
    read_at: zTimestamp().nullable(),
  },
  indexes: ['read_at'],
});

export const DOCUMENT_CATEGORIES = [
  'plan',
  'photo',
  'contrat',
  'piece_identite',
  'facture',
  'pv_reception',
  'autre',
] as const;

export const documents = defineEntity({
  table: 'documents',
  label: { one: 'Document', many: 'Documents' },
  resource: 'documents',
  shape: {
    entity: zText(),
    entity_id: zId(),
    name: zText(),
    mime_type: zText(),
    size_bytes: zInt().nonnegative(),
    storage_path: zText(),
    category: z.enum(DOCUMENT_CATEGORIES).default('autre'),
    phase: z.enum(['avant', 'pendant', 'apres']).nullable(),
  },
  search: ['name'],
  indexes: ['entity', 'entity_id'],
});
