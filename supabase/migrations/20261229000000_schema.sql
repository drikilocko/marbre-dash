-- ============================================================================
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

-- Rôles
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  description text,
  permissions text[] not null,
  is_system boolean not null default false
);
comment on table public.roles is 'Rôles — ressource RBAC : system.roles';
-- Permissions
create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  module text not null,
  action text not null,
  label text not null
);
comment on table public.permissions is 'Permissions — ressource RBAC : system.roles';
-- Utilisateurs
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  email text not null,
  full_name text not null,
  role_id uuid not null,
  employee_id uuid,
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  last_login_at timestamptz
);
comment on table public.users is 'Utilisateurs — ressource RBAC : system.users';
-- Journal d'audit
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  user_id uuid,
  action text not null check (action in ('create', 'update', 'delete', 'restore', 'login', 'logout', 'export')),
  entity text not null,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb
);
comment on table public.audit_logs is 'Journal d''audit — ressource RBAC : system.audit';
-- Paramètres
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  key text not null,
  value jsonb not null,
  description text
);
comment on table public.settings is 'Paramètres — ressource RBAC : system.settings';
-- Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  user_id uuid,
  title text not null,
  body text,
  level text not null default 'info' check (level in ('info', 'success', 'warning', 'danger')),
  link text,
  entity text,
  entity_id uuid,
  read_at timestamptz
);
comment on table public.notifications is 'Notifications — ressource RBAC : notifications';
-- Documents
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  entity text not null,
  entity_id uuid not null,
  name text not null,
  mime_type text not null,
  size_bytes integer not null,
  storage_path text not null,
  category text not null default 'autre' check (category in ('plan', 'photo', 'contrat', 'piece_identite', 'facture', 'pv_reception', 'autre')),
  phase text check (phase is null or phase in ('avant', 'pendant', 'apres'))
);
comment on table public.documents is 'Documents — ressource RBAC : documents';
-- Clients
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  type text not null check (type in ('particulier', 'professionnel', 'architecte', 'promoteur', 'revendeur')),
  name text not null,
  company text,
  phone text not null,
  phone2 text,
  email text,
  city text not null default 'Lomé',
  district text,
  address text,
  nif text,
  rccm text,
  payment_terms_days integer not null default 0,
  credit_limit bigint not null default 0,
  source text not null default 'autre' check (source in ('bouche_a_oreille', 'facebook', 'whatsapp', 'site_web', 'salon', 'architecte', 'passage', 'autre')),
  tags text[] not null default '{}'::text[],
  score integer not null default 50,
  status text not null default 'actif' check (status in ('actif', 'inactif', 'prospect')),
  sales_rep_id uuid,
  notes text
);
comment on table public.clients is 'Clients — ressource RBAC : clients';
-- Contacts
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  client_id uuid not null,
  name text not null,
  role text,
  phone text,
  email text,
  is_primary boolean not null default false
);
comment on table public.contacts is 'Contacts — ressource RBAC : clients';
-- Adresses de chantier
create table if not exists public.client_addresses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  client_id uuid not null,
  label text not null,
  address text not null,
  city text not null default 'Lomé',
  district text,
  gps text,
  is_default boolean not null default false
);
comment on table public.client_addresses is 'Adresses de chantier — ressource RBAC : clients';
-- Prospects
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  client_id uuid,
  name text not null,
  phone text not null,
  email text,
  project_type text not null check (project_type in ('plan_travail', 'escalier', 'dallage', 'facade', 'vasque', 'salle_de_bain', 'cheminee', 'funeraire', 'autre')),
  stage text not null default 'nouveau' check (stage in ('nouveau', 'mesures', 'devis_envoye', 'negociation', 'gagne', 'perdu')),
  estimated_amount bigint not null default 0,
  probability integer not null default 20,
  lost_reason text,
  source text not null default 'autre' check (source in ('bouche_a_oreille', 'facebook', 'whatsapp', 'site_web', 'salon', 'architecte', 'passage', 'autre')),
  assigned_to uuid,
  expected_close_date date,
  notes text
);
comment on table public.leads is 'Prospects — ressource RBAC : leads';
-- Activités
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  type text not null check (type in ('appel', 'rdv', 'metre', 'relance', 'email', 'whatsapp', 'note', 'tache')),
  subject text not null,
  description text,
  client_id uuid,
  lead_id uuid,
  project_id uuid,
  assigned_to uuid,
  due_at timestamptz,
  done_at timestamptz
);
comment on table public.activities is 'Activités — ressource RBAC : leads';
-- Devis
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  client_id uuid not null,
  lead_id uuid,
  version integer not null default 1,
  parent_quote_id uuid,
  status text not null default 'brouillon' check (status in ('brouillon', 'envoye', 'accepte', 'refuse', 'expire')),
  issue_date date not null,
  valid_until date not null,
  site_address text,
  subtotal bigint not null,
  discount bigint not null default 0,
  tax_rate numeric(14,4) not null default 18,
  tax_amount bigint not null,
  total bigint not null,
  cost_total bigint not null default 0,
  waste_rate numeric(14,4) not null default 10,
  sales_rep_id uuid,
  notes text
);
comment on table public.quotes is 'Devis — ressource RBAC : quotes';
-- Lignes de devis
create table if not exists public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  quote_id uuid not null,
  position integer not null,
  kind text not null check (kind in ('matiere', 'faconnage', 'chant', 'decoupe', 'credence', 'pose', 'transport', 'autre')),
  material_id uuid,
  description text not null,
  finish text check (finish is null or finish in ('poli', 'adouci', 'flamme', 'boucharde', 'brosse', 'vieilli')),
  thickness_mm integer,
  length_mm integer,
  width_mm integer,
  quantity numeric(14,4) not null,
  unit text not null check (unit in ('m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h')),
  unit_price bigint not null,
  unit_cost bigint not null default 0,
  discount_rate numeric(14,4) not null default 0,
  total bigint not null
);
comment on table public.quote_lines is 'Lignes de devis — ressource RBAC : quotes';
-- Commandes
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  quote_id uuid,
  client_id uuid not null,
  status text not null default 'confirmee' check (status in ('confirmee', 'en_production', 'prete', 'livree', 'posee', 'annulee')),
  order_date date not null,
  expected_date date,
  deposit_amount bigint not null default 0,
  total bigint not null,
  notes text
);
comment on table public.orders is 'Commandes — ressource RBAC : orders';
-- Factures
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  client_id uuid not null,
  order_id uuid,
  project_id uuid,
  type text not null default 'finale' check (type in ('acompte', 'situation', 'finale', 'avoir')),
  status text not null default 'brouillon' check (status in ('brouillon', 'emise', 'partiellement_payee', 'payee', 'en_retard', 'annulee')),
  issue_date date not null,
  due_date date not null,
  subtotal bigint not null,
  tax_rate numeric(14,4) not null default 18,
  tax_amount bigint not null,
  total bigint not null,
  amount_paid bigint not null default 0,
  reminder_level integer not null default 0,
  notes text
);
comment on table public.invoices is 'Factures — ressource RBAC : invoices';
-- Lignes de facture
create table if not exists public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  invoice_id uuid not null,
  position integer not null,
  description text not null,
  quantity numeric(14,4) not null,
  unit text not null check (unit in ('m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h')),
  unit_price bigint not null,
  tax_rate numeric(14,4) not null default 18,
  total bigint not null
);
comment on table public.invoice_lines is 'Lignes de facture — ressource RBAC : invoices';
-- Encaissements
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  invoice_id uuid,
  client_id uuid not null,
  amount bigint not null,
  method text not null check (method in ('especes', 'virement', 'cheque', 'effet', 'mobile_money')),
  paid_at date not null,
  reference text,
  cheque_due_date date,
  cash_account_id uuid,
  notes text
);
comment on table public.payments is 'Encaissements — ressource RBAC : payments';
-- Avoirs
create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  invoice_id uuid not null,
  client_id uuid not null,
  issue_date date not null,
  amount bigint not null,
  reason text not null,
  status text not null default 'emis' check (status in ('emis', 'impute', 'rembourse'))
);
comment on table public.credit_notes is 'Avoirs — ressource RBAC : invoices';
-- Projets
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  client_id uuid not null,
  order_id uuid,
  quote_id uuid,
  type text not null check (type in ('plan_travail', 'escalier', 'dallage', 'facade', 'vasque', 'salle_de_bain', 'cheminee', 'funeraire', 'autre')),
  status text not null default 'a_planifier' check (status in ('a_planifier', 'mesures', 'en_production', 'pret_pose', 'en_pose', 'termine', 'sav', 'annule')),
  manager_id uuid,
  site_address text not null,
  city text not null default 'Lomé',
  planned_start date,
  planned_end date,
  actual_start date,
  actual_end date,
  sale_amount bigint not null default 0,
  estimated_cost bigint not null default 0,
  material_cost bigint not null default 0,
  labor_cost bigint not null default 0,
  subcontract_cost bigint not null default 0,
  transport_cost bigint not null default 0,
  progress integer not null default 0,
  notes text
);
comment on table public.projects is 'Projets — ressource RBAC : projects';
-- Tâches
create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  project_id uuid not null,
  title text not null,
  status text not null default 'a_faire' check (status in ('a_faire', 'en_cours', 'fait')),
  assignee_id uuid,
  start_date date,
  due_date date,
  depends_on_id uuid,
  position integer not null default 0
);
comment on table public.project_tasks is 'Tâches — ressource RBAC : projects';
-- Poses
create table if not exists public.installations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  project_id uuid not null,
  team_lead_id uuid,
  team_member_ids uuid[] not null default '{}'::uuid[],
  vehicle text,
  scheduled_date date not null,
  start_time text check (start_time is null or start_time ~ '^[0-9]{2}:[0-9]{2}$'),
  status text not null default 'planifiee' check (status in ('planifiee', 'en_cours', 'terminee', 'reportee')),
  reception_signed_at timestamptz,
  signed_by text,
  signature_path text,
  reserves text
);
comment on table public.installations is 'Poses — ressource RBAC : projects';
-- Tickets SAV
create table if not exists public.after_sales_tickets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  project_id uuid,
  client_id uuid not null,
  title text not null,
  description text,
  status text not null default 'ouvert' check (status in ('ouvert', 'planifie', 'en_cours', 'resolu', 'clos')),
  priority text not null default 'normale' check (priority in ('basse', 'normale', 'haute', 'urgente')),
  under_warranty boolean not null default true,
  opened_at date not null,
  resolved_at date,
  cost bigint not null default 0,
  assigned_to uuid
);
comment on table public.after_sales_tickets is 'Tickets SAV — ressource RBAC : sav';
-- Matières
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  family text not null check (family in ('marbre', 'granit', 'travertin', 'onyx', 'quartz', 'ceramique', 'pierre_locale')),
  origin text not null,
  finishes text[] not null default array['poli']::text[],
  thicknesses_mm integer[] not null default array[20, 30]::integer[],
  purchase_price_m2 bigint not null,
  sale_price_m2 bigint not null,
  cmup_m2 bigint not null default 0,
  color text,
  photo_url text,
  min_stock_m2 numeric(14,4) not null default 0,
  is_active boolean not null default true
);
comment on table public.materials is 'Matières — ressource RBAC : stock';
-- Emplacements
create table if not exists public.warehouses_locations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  type text not null check (type in ('chevalet', 'rack', 'zone', 'depot')),
  capacity integer,
  is_active boolean not null default true
);
comment on table public.warehouses_locations is 'Emplacements — ressource RBAC : stock';
-- Blocs
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  material_id uuid not null,
  supplier_id uuid,
  lot text not null,
  length_mm integer not null,
  width_mm integer not null,
  height_mm integer not null,
  weight_kg numeric(14,4),
  status text not null default 'en_stock' check (status in ('en_stock', 'en_debitage', 'debite')),
  received_at date,
  cost bigint not null default 0,
  location_id uuid
);
comment on table public.blocks is 'Blocs — ressource RBAC : stock';
-- Tranches
create table if not exists public.slabs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  material_id uuid not null,
  block_id uuid,
  lot text not null,
  length_mm integer not null,
  width_mm integer not null,
  thickness_mm integer not null,
  area_m2 numeric(14,4) not null,
  finish text not null default 'poli' check (finish in ('poli', 'adouci', 'flamme', 'boucharde', 'brosse', 'vieilli')),
  location_id uuid,
  status text not null default 'disponible' check (status in ('disponible', 'reservee', 'en_decoupe', 'vendue', 'rebut')),
  reserved_project_id uuid,
  unit_cost bigint not null default 0,
  photo_url text,
  received_at date
);
comment on table public.slabs is 'Tranches — ressource RBAC : stock';
-- Chutes
create table if not exists public.offcuts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  material_id uuid not null,
  slab_id uuid,
  length_mm integer not null,
  width_mm integer not null,
  thickness_mm integer not null,
  area_m2 numeric(14,4) not null,
  location_id uuid,
  status text not null default 'disponible' check (status in ('disponible', 'reservee', 'utilisee', 'rebut')),
  notes text
);
comment on table public.offcuts is 'Chutes — ressource RBAC : stock';
-- Consommables
create table if not exists public.consumables (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  category text not null check (category in ('colle', 'mastic', 'resine', 'fixation', 'evier', 'vasque', 'disque', 'meule', 'abrasif', 'epi', 'autre')),
  unit text not null check (unit in ('m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h')),
  quantity numeric(14,4) not null default 0,
  alert_threshold numeric(14,4) not null default 0,
  unit_cost bigint not null default 0,
  supplier_id uuid,
  location_id uuid
);
comment on table public.consumables is 'Consommables — ressource RBAC : stock';
-- Mouvements de stock
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  type text not null check (type in ('entree', 'sortie', 'transfert', 'ajustement')),
  item_type text not null check (item_type in ('slab', 'block', 'offcut', 'consumable', 'material')),
  item_id uuid not null,
  material_id uuid,
  quantity numeric(14,4) not null,
  unit text not null check (unit in ('m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h')),
  unit_cost bigint not null default 0,
  from_location_id uuid,
  to_location_id uuid,
  project_id uuid,
  reference text,
  moved_at timestamptz not null,
  notes text
);
comment on table public.stock_movements is 'Mouvements de stock — ressource RBAC : stock';
-- Fournisseurs
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  country text not null,
  city text,
  phone text,
  email text,
  contact_name text,
  nif text,
  lead_time_days integer not null default 30,
  rating integer not null default 3,
  categories text[] not null default '{}'::text[],
  payment_terms_days integer not null default 30,
  notes text
);
comment on table public.suppliers is 'Fournisseurs — ressource RBAC : suppliers';
-- Bons de commande
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  supplier_id uuid not null,
  status text not null default 'brouillon' check (status in ('brouillon', 'envoye', 'partiellement_recu', 'recu', 'annule')),
  order_date date not null,
  expected_date date,
  currency text not null default 'XOF',
  subtotal bigint not null,
  freight_cost bigint not null default 0,
  customs_cost bigint not null default 0,
  other_costs bigint not null default 0,
  total bigint not null,
  container_number text,
  customs_status text not null default 'non_applicable' check (customs_status in ('non_applicable', 'en_transit', 'au_port', 'dedouane')),
  notes text
);
comment on table public.purchase_orders is 'Bons de commande — ressource RBAC : purchases';
-- Lignes de commande fournisseur
create table if not exists public.po_lines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  purchase_order_id uuid not null,
  material_id uuid,
  consumable_id uuid,
  description text not null,
  quantity numeric(14,4) not null,
  unit text not null check (unit in ('m2', 'ml', 'u', 'forfait', 'kg', 'l', 'h')),
  unit_price bigint not null,
  received_quantity numeric(14,4) not null default 0,
  total bigint not null
);
comment on table public.po_lines is 'Lignes de commande fournisseur — ressource RBAC : purchases';
-- Réceptions
create table if not exists public.receptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  purchase_order_id uuid not null,
  received_at date not null,
  received_by uuid,
  is_partial boolean not null default false,
  lines jsonb not null default '[]'::jsonb,
  notes text
);
comment on table public.receptions is 'Réceptions — ressource RBAC : purchases';
-- Factures fournisseurs
create table if not exists public.supplier_invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  supplier_id uuid not null,
  purchase_order_id uuid,
  issue_date date not null,
  due_date date not null,
  total bigint not null,
  amount_paid bigint not null default 0,
  status text not null default 'a_payer' check (status in ('a_payer', 'partiellement_payee', 'payee', 'en_retard')),
  notes text
);
comment on table public.supplier_invoices is 'Factures fournisseurs — ressource RBAC : purchases';
-- Ordres de fabrication
create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  number text not null,
  project_id uuid,
  order_id uuid,
  status text not null default 'planifie' check (status in ('planifie', 'en_cours', 'en_pause', 'termine', 'annule')),
  priority text not null default 'normale' check (priority in ('basse', 'normale', 'haute', 'urgente')),
  planned_start date,
  planned_end date,
  actual_end date,
  notes text
);
comment on table public.work_orders is 'Ordres de fabrication — ressource RBAC : production';
-- Opérations
create table if not exists public.operations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  work_order_id uuid not null,
  type text not null check (type in ('debitage', 'decoupe', 'faconnage', 'polissage', 'finition', 'controle_qualite', 'emballage')),
  machine_id uuid,
  operator_id uuid,
  status text not null default 'en_attente' check (status in ('en_attente', 'en_cours', 'termine', 'bloque')),
  sequence integer not null,
  planned_minutes integer not null default 60,
  actual_minutes integer,
  started_at timestamptz,
  finished_at timestamptz,
  notes text
);
comment on table public.operations is 'Opérations — ressource RBAC : production';
-- Machines
create table if not exists public.machines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  type text not null check (type in ('pont_scie', 'cnc', 'waterjet', 'polisseuse', 'chanfreineuse', 'autre')),
  brand text,
  model text,
  serial_number text,
  purchase_date date,
  hours_counter integer not null default 0,
  status text not null default 'en_service' check (status in ('en_service', 'en_maintenance', 'en_panne', 'hors_service')),
  next_maintenance_date date,
  location text
);
comment on table public.machines is 'Machines — ressource RBAC : machines';
-- Maintenances
create table if not exists public.maintenance (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  machine_id uuid not null,
  type text not null check (type in ('preventive', 'corrective', 'panne')),
  scheduled_date date not null,
  done_date date,
  description text not null,
  cost bigint not null default 0,
  downtime_hours numeric(14,4) not null default 0,
  technician text,
  status text not null default 'planifiee' check (status in ('planifiee', 'realisee', 'annulee'))
);
comment on table public.maintenance is 'Maintenances — ressource RBAC : machines';
-- Temps pointés
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  project_id uuid,
  operation_id uuid,
  work_date date not null,
  minutes integer not null,
  activity text,
  notes text
);
comment on table public.time_entries is 'Temps pointés — ressource RBAC : production';
-- Non-conformités
create table if not exists public.non_conformities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  work_order_id uuid,
  slab_id uuid,
  type text not null check (type in ('casse', 'defaut_matiere', 'erreur_cote', 'finition', 'autre')),
  description text not null,
  cost bigint not null default 0,
  detected_at date not null,
  responsible_id uuid
);
comment on table public.non_conformities is 'Non-conformités — ressource RBAC : production';
-- Départements
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  code text not null,
  name text not null,
  manager_id uuid,
  parent_id uuid
);
comment on table public.departments is 'Départements — ressource RBAC : hr.employees';
-- Postes
create table if not exists public.positions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  title text not null,
  department_id uuid not null,
  category text not null check (category in ('direction', 'production', 'pose', 'logistique', 'commercial', 'administratif'))
);
comment on table public.positions is 'Postes — ressource RBAC : hr.employees';
-- Employés
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  matricule text not null,
  first_name text not null,
  last_name text not null,
  gender text not null check (gender in ('M', 'F')),
  birth_date date,
  phone text not null,
  email text,
  address text,
  photo_url text,
  position_id uuid not null,
  department_id uuid not null,
  manager_id uuid,
  hire_date date not null,
  contract_type text not null check (contract_type in ('cdi', 'cdd', 'journalier', 'interim', 'stage')),
  status text not null default 'actif' check (status in ('actif', 'en_conge', 'suspendu', 'sorti')),
  cnss_number text,
  id_card_number text,
  emergency_contact text,
  qr_code text not null,
  skills jsonb not null default '{}'::jsonb
);
comment on table public.employees is 'Employés — ressource RBAC : hr.employees';
-- Contrats
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  type text not null check (type in ('cdi', 'cdd', 'journalier', 'interim', 'stage')),
  start_date date not null,
  end_date date,
  trial_end_date date,
  base_salary bigint not null,
  daily_rate bigint,
  weekly_hours numeric(14,4) not null default 40,
  bank_name text,
  rib text,
  status text not null default 'actif' check (status in ('actif', 'termine', 'resilie'))
);
comment on table public.contracts is 'Contrats — ressource RBAC : hr.contracts';
-- Présences
create table if not exists public.attendances (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  work_date date not null,
  check_in text check (check_in is null or check_in ~ '^[0-9]{2}:[0-9]{2}$'),
  check_out text check (check_out is null or check_out ~ '^[0-9]{2}:[0-9]{2}$'),
  status text not null check (status in ('present', 'retard', 'absent', 'conge', 'ferie', 'mission')),
  late_minutes integer not null default 0,
  overtime_minutes integer not null default 0,
  source text not null default 'manuel' check (source in ('manuel', 'qr', 'import')),
  notes text
);
comment on table public.attendances is 'Présences — ressource RBAC : hr.attendance';
-- Congés
create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  type text not null check (type in ('annuel', 'maladie', 'maternite', 'sans_solde', 'evenement_familial', 'autre')),
  start_date date not null,
  end_date date not null,
  days numeric(14,4) not null,
  status text not null default 'en_attente' check (status in ('en_attente', 'approuve', 'refuse', 'annule')),
  reason text,
  approved_by uuid,
  approved_at timestamptz
);
comment on table public.leaves is 'Congés — ressource RBAC : hr.leaves';
-- Soldes de congés
create table if not exists public.leave_balances (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  year integer not null,
  acquired numeric(14,4) not null,
  taken numeric(14,4) not null default 0,
  carried_over numeric(14,4) not null default 0
);
comment on table public.leave_balances is 'Soldes de congés — ressource RBAC : hr.leaves';
-- Paies
create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  period text not null,
  status text not null default 'brouillon' check (status in ('brouillon', 'valide', 'paye')),
  run_date date,
  total_gross bigint not null default 0,
  total_net bigint not null default 0,
  total_employer_charges bigint not null default 0,
  validated_by uuid
);
comment on table public.payroll_runs is 'Paies — ressource RBAC : hr.payroll';
-- Bulletins de paie
create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  payroll_run_id uuid not null,
  employee_id uuid not null,
  base_salary bigint not null,
  gross bigint not null,
  employee_deductions bigint not null,
  employer_charges bigint not null,
  net bigint not null,
  worked_days numeric(14,4) not null,
  overtime_hours numeric(14,4) not null default 0,
  status text not null default 'brouillon' check (status in ('brouillon', 'valide', 'paye')),
  paid_at date
);
comment on table public.payslips is 'Bulletins de paie — ressource RBAC : hr.payroll';
-- Rubriques de paie
create table if not exists public.payslip_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  payslip_id uuid not null,
  code text not null,
  label text not null,
  kind text not null check (kind in ('gain', 'retenue', 'cotisation_salariale', 'cotisation_patronale')),
  base bigint,
  rate numeric(14,4),
  amount bigint not null
);
comment on table public.payslip_items is 'Rubriques de paie — ressource RBAC : hr.payroll';
-- Avances et prêts
create table if not exists public.advances_loans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  type text not null check (type in ('avance', 'pret')),
  amount bigint not null,
  granted_at date not null,
  installments integer not null default 1,
  monthly_deduction bigint not null,
  remaining bigint not null,
  status text not null default 'en_cours' check (status in ('en_cours', 'solde', 'annule')),
  reason text
);
comment on table public.advances_loans is 'Avances et prêts — ressource RBAC : hr.payroll';
-- EPI remis
create table if not exists public.ppe_issues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  item text not null check (item in ('gants', 'lunettes', 'masque_anti_silice', 'chaussures', 'casque', 'bouchons_oreilles', 'combinaison', 'autre')),
  quantity integer not null default 1,
  issued_at date not null,
  expiry_date date,
  notes text
);
comment on table public.ppe_issues is 'EPI remis — ressource RBAC : hr.safety';
-- Formations et habilitations
create table if not exists public.trainings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  title text not null,
  type text not null check (type in ('habilitation', 'formation', 'certification')),
  provider text,
  obtained_at date not null,
  expires_at date,
  notes text
);
comment on table public.trainings is 'Formations et habilitations — ressource RBAC : hr.safety';
-- Visites médicales
create table if not exists public.medical_visits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  type text not null check (type in ('embauche', 'periodique', 'reprise', 'autre')),
  visit_date date not null,
  next_visit_date date,
  result text not null check (result in ('apte', 'apte_avec_reserves', 'inapte')),
  notes text
);
comment on table public.medical_visits is 'Visites médicales — ressource RBAC : hr.safety';
-- Accidents et incidents
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid,
  type text not null check (type in ('accident_travail', 'presque_accident', 'maladie_pro', 'autre')),
  occurred_at timestamptz not null,
  location text,
  description text not null,
  severity text not null check (severity in ('leger', 'moyen', 'grave')),
  lost_days integer not null default 0,
  actions text
);
comment on table public.incidents is 'Accidents et incidents — ressource RBAC : hr.safety';
-- Évaluations annuelles
create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  employee_id uuid not null,
  year integer not null,
  evaluator_id uuid,
  score integer not null,
  strengths text,
  improvements text,
  objectives text
);
comment on table public.evaluations is 'Évaluations annuelles — ressource RBAC : hr.employees';
-- Comptes de trésorerie
create table if not exists public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  name text not null,
  type text not null check (type in ('caisse', 'banque', 'mobile_money')),
  bank_name text,
  account_number text,
  opening_balance bigint not null default 0,
  balance bigint not null default 0,
  currency text not null default 'XOF',
  is_active boolean not null default true
);
comment on table public.cash_accounts is 'Comptes de trésorerie — ressource RBAC : finance';
-- Mouvements de trésorerie
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  cash_account_id uuid not null,
  type text not null check (type in ('encaissement', 'decaissement', 'virement_interne')),
  amount bigint not null,
  occurred_at date not null,
  label text not null,
  category text,
  reference text,
  payment_id uuid,
  expense_id uuid,
  supplier_invoice_id uuid,
  counterpart_account_id uuid,
  reconciled boolean not null default false
);
comment on table public.transactions is 'Mouvements de trésorerie — ressource RBAC : finance';
-- Dépenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  category text not null check (category in ('energie', 'eau', 'carburant', 'loyer', 'entretien', 'sous_traitance', 'transport', 'telecom', 'fournitures', 'impots_taxes', 'autre')),
  label text not null,
  amount bigint not null,
  expense_date date not null,
  cash_account_id uuid,
  supplier_id uuid,
  project_id uuid,
  payment_method text not null default 'especes' check (payment_method in ('especes', 'virement', 'cheque', 'effet', 'mobile_money')),
  reference text,
  syscohada_account text,
  notes text
);
comment on table public.expenses is 'Dépenses — ressource RBAC : finance';

-- Clés étrangères et index ---------------------------------------------------
alter table public.roles add constraint roles_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists roles_deleted_at_idx on public.roles (deleted_at);
create index if not exists roles_updated_at_idx on public.roles (updated_at);
create index if not exists roles_code_trgm_idx on public.roles using gin (code gin_trgm_ops);
create index if not exists roles_name_trgm_idx on public.roles using gin (name gin_trgm_ops);
create unique index if not exists roles_code_key on public.roles (code) where deleted_at is null;
create trigger roles_set_updated_at before update on public.roles for each row execute function public.set_updated_at();
alter table public.permissions add constraint permissions_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists permissions_deleted_at_idx on public.permissions (deleted_at);
create index if not exists permissions_updated_at_idx on public.permissions (updated_at);
create index if not exists permissions_code_trgm_idx on public.permissions using gin (code gin_trgm_ops);
create index if not exists permissions_label_trgm_idx on public.permissions using gin (label gin_trgm_ops);
create unique index if not exists permissions_code_key on public.permissions (code) where deleted_at is null;
create trigger permissions_set_updated_at before update on public.permissions for each row execute function public.set_updated_at();
alter table public.users add constraint users_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.users add constraint users_role_id_fkey foreign key (role_id) references public.roles (id) on delete restrict;
create index if not exists users_role_id_idx on public.users (role_id);
alter table public.users add constraint users_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists users_employee_id_idx on public.users (employee_id);
create index if not exists users_deleted_at_idx on public.users (deleted_at);
create index if not exists users_updated_at_idx on public.users (updated_at);
create index if not exists users_email_trgm_idx on public.users using gin (email gin_trgm_ops);
create index if not exists users_full_name_trgm_idx on public.users using gin (full_name gin_trgm_ops);
create unique index if not exists users_email_key on public.users (email) where deleted_at is null;
create trigger users_set_updated_at before update on public.users for each row execute function public.set_updated_at();
alter table public.audit_logs add constraint audit_logs_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.audit_logs add constraint audit_logs_user_id_fkey foreign key (user_id) references public.users (id) on delete restrict;
create index if not exists audit_logs_user_id_idx on public.audit_logs (user_id);
create index if not exists audit_logs_deleted_at_idx on public.audit_logs (deleted_at);
create index if not exists audit_logs_updated_at_idx on public.audit_logs (updated_at);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity);
create index if not exists audit_logs_entity_id_idx on public.audit_logs (entity_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at);
create trigger audit_logs_set_updated_at before update on public.audit_logs for each row execute function public.set_updated_at();
alter table public.settings add constraint settings_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists settings_deleted_at_idx on public.settings (deleted_at);
create index if not exists settings_updated_at_idx on public.settings (updated_at);
create unique index if not exists settings_key_key on public.settings (key) where deleted_at is null;
create trigger settings_set_updated_at before update on public.settings for each row execute function public.set_updated_at();
alter table public.notifications add constraint notifications_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.notifications add constraint notifications_user_id_fkey foreign key (user_id) references public.users (id) on delete restrict;
create index if not exists notifications_user_id_idx on public.notifications (user_id);
create index if not exists notifications_deleted_at_idx on public.notifications (deleted_at);
create index if not exists notifications_updated_at_idx on public.notifications (updated_at);
create index if not exists notifications_read_at_idx on public.notifications (read_at);
create trigger notifications_set_updated_at before update on public.notifications for each row execute function public.set_updated_at();
alter table public.documents add constraint documents_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists documents_deleted_at_idx on public.documents (deleted_at);
create index if not exists documents_updated_at_idx on public.documents (updated_at);
create index if not exists documents_entity_idx on public.documents (entity);
create index if not exists documents_entity_id_idx on public.documents (entity_id);
create index if not exists documents_name_trgm_idx on public.documents using gin (name gin_trgm_ops);
create trigger documents_set_updated_at before update on public.documents for each row execute function public.set_updated_at();
alter table public.clients add constraint clients_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.clients add constraint clients_sales_rep_id_fkey foreign key (sales_rep_id) references public.employees (id) on delete restrict;
create index if not exists clients_sales_rep_id_idx on public.clients (sales_rep_id);
create index if not exists clients_deleted_at_idx on public.clients (deleted_at);
create index if not exists clients_updated_at_idx on public.clients (updated_at);
create index if not exists clients_type_idx on public.clients (type);
create index if not exists clients_status_idx on public.clients (status);
create index if not exists clients_city_idx on public.clients (city);
create index if not exists clients_code_trgm_idx on public.clients using gin (code gin_trgm_ops);
create index if not exists clients_name_trgm_idx on public.clients using gin (name gin_trgm_ops);
create index if not exists clients_company_trgm_idx on public.clients using gin (company gin_trgm_ops);
create index if not exists clients_phone_trgm_idx on public.clients using gin (phone gin_trgm_ops);
create index if not exists clients_email_trgm_idx on public.clients using gin (email gin_trgm_ops);
create index if not exists clients_district_trgm_idx on public.clients using gin (district gin_trgm_ops);
create unique index if not exists clients_code_key on public.clients (code) where deleted_at is null;
create trigger clients_set_updated_at before update on public.clients for each row execute function public.set_updated_at();
alter table public.contacts add constraint contacts_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.contacts add constraint contacts_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists contacts_client_id_idx on public.contacts (client_id);
create index if not exists contacts_deleted_at_idx on public.contacts (deleted_at);
create index if not exists contacts_updated_at_idx on public.contacts (updated_at);
create index if not exists contacts_name_trgm_idx on public.contacts using gin (name gin_trgm_ops);
create index if not exists contacts_phone_trgm_idx on public.contacts using gin (phone gin_trgm_ops);
create trigger contacts_set_updated_at before update on public.contacts for each row execute function public.set_updated_at();
alter table public.client_addresses add constraint client_addresses_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.client_addresses add constraint client_addresses_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists client_addresses_client_id_idx on public.client_addresses (client_id);
create index if not exists client_addresses_deleted_at_idx on public.client_addresses (deleted_at);
create index if not exists client_addresses_updated_at_idx on public.client_addresses (updated_at);
create trigger client_addresses_set_updated_at before update on public.client_addresses for each row execute function public.set_updated_at();
alter table public.leads add constraint leads_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.leads add constraint leads_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists leads_client_id_idx on public.leads (client_id);
alter table public.leads add constraint leads_assigned_to_fkey foreign key (assigned_to) references public.employees (id) on delete restrict;
create index if not exists leads_assigned_to_idx on public.leads (assigned_to);
create index if not exists leads_deleted_at_idx on public.leads (deleted_at);
create index if not exists leads_updated_at_idx on public.leads (updated_at);
create index if not exists leads_stage_idx on public.leads (stage);
create index if not exists leads_name_trgm_idx on public.leads using gin (name gin_trgm_ops);
create index if not exists leads_phone_trgm_idx on public.leads using gin (phone gin_trgm_ops);
create trigger leads_set_updated_at before update on public.leads for each row execute function public.set_updated_at();
alter table public.activities add constraint activities_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.activities add constraint activities_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists activities_client_id_idx on public.activities (client_id);
alter table public.activities add constraint activities_lead_id_fkey foreign key (lead_id) references public.leads (id) on delete restrict;
create index if not exists activities_lead_id_idx on public.activities (lead_id);
alter table public.activities add constraint activities_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists activities_project_id_idx on public.activities (project_id);
alter table public.activities add constraint activities_assigned_to_fkey foreign key (assigned_to) references public.users (id) on delete restrict;
create index if not exists activities_assigned_to_idx on public.activities (assigned_to);
create index if not exists activities_deleted_at_idx on public.activities (deleted_at);
create index if not exists activities_updated_at_idx on public.activities (updated_at);
create index if not exists activities_type_idx on public.activities (type);
create index if not exists activities_due_at_idx on public.activities (due_at);
create index if not exists activities_subject_trgm_idx on public.activities using gin (subject gin_trgm_ops);
create trigger activities_set_updated_at before update on public.activities for each row execute function public.set_updated_at();
alter table public.quotes add constraint quotes_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.quotes add constraint quotes_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists quotes_client_id_idx on public.quotes (client_id);
alter table public.quotes add constraint quotes_lead_id_fkey foreign key (lead_id) references public.leads (id) on delete restrict;
create index if not exists quotes_lead_id_idx on public.quotes (lead_id);
alter table public.quotes add constraint quotes_parent_quote_id_fkey foreign key (parent_quote_id) references public.quotes (id) on delete restrict;
create index if not exists quotes_parent_quote_id_idx on public.quotes (parent_quote_id);
alter table public.quotes add constraint quotes_sales_rep_id_fkey foreign key (sales_rep_id) references public.employees (id) on delete restrict;
create index if not exists quotes_sales_rep_id_idx on public.quotes (sales_rep_id);
create index if not exists quotes_deleted_at_idx on public.quotes (deleted_at);
create index if not exists quotes_updated_at_idx on public.quotes (updated_at);
create index if not exists quotes_status_idx on public.quotes (status);
create index if not exists quotes_issue_date_idx on public.quotes (issue_date);
create index if not exists quotes_number_trgm_idx on public.quotes using gin (number gin_trgm_ops);
create index if not exists quotes_site_address_trgm_idx on public.quotes using gin (site_address gin_trgm_ops);
create unique index if not exists quotes_number_version_key on public.quotes (number, version) where deleted_at is null;
create trigger quotes_set_updated_at before update on public.quotes for each row execute function public.set_updated_at();
alter table public.quote_lines add constraint quote_lines_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.quote_lines add constraint quote_lines_quote_id_fkey foreign key (quote_id) references public.quotes (id) on delete restrict;
create index if not exists quote_lines_quote_id_idx on public.quote_lines (quote_id);
alter table public.quote_lines add constraint quote_lines_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists quote_lines_material_id_idx on public.quote_lines (material_id);
create index if not exists quote_lines_deleted_at_idx on public.quote_lines (deleted_at);
create index if not exists quote_lines_updated_at_idx on public.quote_lines (updated_at);
create trigger quote_lines_set_updated_at before update on public.quote_lines for each row execute function public.set_updated_at();
alter table public.orders add constraint orders_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.orders add constraint orders_quote_id_fkey foreign key (quote_id) references public.quotes (id) on delete restrict;
create index if not exists orders_quote_id_idx on public.orders (quote_id);
alter table public.orders add constraint orders_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists orders_client_id_idx on public.orders (client_id);
create index if not exists orders_deleted_at_idx on public.orders (deleted_at);
create index if not exists orders_updated_at_idx on public.orders (updated_at);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_order_date_idx on public.orders (order_date);
create index if not exists orders_number_trgm_idx on public.orders using gin (number gin_trgm_ops);
create unique index if not exists orders_number_key on public.orders (number) where deleted_at is null;
create trigger orders_set_updated_at before update on public.orders for each row execute function public.set_updated_at();
alter table public.invoices add constraint invoices_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.invoices add constraint invoices_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists invoices_client_id_idx on public.invoices (client_id);
alter table public.invoices add constraint invoices_order_id_fkey foreign key (order_id) references public.orders (id) on delete restrict;
create index if not exists invoices_order_id_idx on public.invoices (order_id);
alter table public.invoices add constraint invoices_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists invoices_project_id_idx on public.invoices (project_id);
create index if not exists invoices_deleted_at_idx on public.invoices (deleted_at);
create index if not exists invoices_updated_at_idx on public.invoices (updated_at);
create index if not exists invoices_status_idx on public.invoices (status);
create index if not exists invoices_issue_date_idx on public.invoices (issue_date);
create index if not exists invoices_due_date_idx on public.invoices (due_date);
create index if not exists invoices_number_trgm_idx on public.invoices using gin (number gin_trgm_ops);
create unique index if not exists invoices_number_key on public.invoices (number) where deleted_at is null;
create trigger invoices_set_updated_at before update on public.invoices for each row execute function public.set_updated_at();
alter table public.invoice_lines add constraint invoice_lines_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.invoice_lines add constraint invoice_lines_invoice_id_fkey foreign key (invoice_id) references public.invoices (id) on delete restrict;
create index if not exists invoice_lines_invoice_id_idx on public.invoice_lines (invoice_id);
create index if not exists invoice_lines_deleted_at_idx on public.invoice_lines (deleted_at);
create index if not exists invoice_lines_updated_at_idx on public.invoice_lines (updated_at);
create trigger invoice_lines_set_updated_at before update on public.invoice_lines for each row execute function public.set_updated_at();
alter table public.payments add constraint payments_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.payments add constraint payments_invoice_id_fkey foreign key (invoice_id) references public.invoices (id) on delete restrict;
create index if not exists payments_invoice_id_idx on public.payments (invoice_id);
alter table public.payments add constraint payments_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists payments_client_id_idx on public.payments (client_id);
alter table public.payments add constraint payments_cash_account_id_fkey foreign key (cash_account_id) references public.cash_accounts (id) on delete restrict;
create index if not exists payments_cash_account_id_idx on public.payments (cash_account_id);
create index if not exists payments_deleted_at_idx on public.payments (deleted_at);
create index if not exists payments_updated_at_idx on public.payments (updated_at);
create index if not exists payments_paid_at_idx on public.payments (paid_at);
create index if not exists payments_method_idx on public.payments (method);
create index if not exists payments_reference_trgm_idx on public.payments using gin (reference gin_trgm_ops);
create trigger payments_set_updated_at before update on public.payments for each row execute function public.set_updated_at();
alter table public.credit_notes add constraint credit_notes_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.credit_notes add constraint credit_notes_invoice_id_fkey foreign key (invoice_id) references public.invoices (id) on delete restrict;
create index if not exists credit_notes_invoice_id_idx on public.credit_notes (invoice_id);
alter table public.credit_notes add constraint credit_notes_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists credit_notes_client_id_idx on public.credit_notes (client_id);
create index if not exists credit_notes_deleted_at_idx on public.credit_notes (deleted_at);
create index if not exists credit_notes_updated_at_idx on public.credit_notes (updated_at);
create index if not exists credit_notes_number_trgm_idx on public.credit_notes using gin (number gin_trgm_ops);
create unique index if not exists credit_notes_number_key on public.credit_notes (number) where deleted_at is null;
create trigger credit_notes_set_updated_at before update on public.credit_notes for each row execute function public.set_updated_at();
alter table public.projects add constraint projects_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.projects add constraint projects_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists projects_client_id_idx on public.projects (client_id);
alter table public.projects add constraint projects_order_id_fkey foreign key (order_id) references public.orders (id) on delete restrict;
create index if not exists projects_order_id_idx on public.projects (order_id);
alter table public.projects add constraint projects_quote_id_fkey foreign key (quote_id) references public.quotes (id) on delete restrict;
create index if not exists projects_quote_id_idx on public.projects (quote_id);
alter table public.projects add constraint projects_manager_id_fkey foreign key (manager_id) references public.employees (id) on delete restrict;
create index if not exists projects_manager_id_idx on public.projects (manager_id);
create index if not exists projects_deleted_at_idx on public.projects (deleted_at);
create index if not exists projects_updated_at_idx on public.projects (updated_at);
create index if not exists projects_status_idx on public.projects (status);
create index if not exists projects_type_idx on public.projects (type);
create index if not exists projects_planned_start_idx on public.projects (planned_start);
create index if not exists projects_planned_end_idx on public.projects (planned_end);
create index if not exists projects_code_trgm_idx on public.projects using gin (code gin_trgm_ops);
create index if not exists projects_name_trgm_idx on public.projects using gin (name gin_trgm_ops);
create index if not exists projects_site_address_trgm_idx on public.projects using gin (site_address gin_trgm_ops);
create unique index if not exists projects_code_key on public.projects (code) where deleted_at is null;
create trigger projects_set_updated_at before update on public.projects for each row execute function public.set_updated_at();
alter table public.project_tasks add constraint project_tasks_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.project_tasks add constraint project_tasks_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists project_tasks_project_id_idx on public.project_tasks (project_id);
alter table public.project_tasks add constraint project_tasks_assignee_id_fkey foreign key (assignee_id) references public.employees (id) on delete restrict;
create index if not exists project_tasks_assignee_id_idx on public.project_tasks (assignee_id);
alter table public.project_tasks add constraint project_tasks_depends_on_id_fkey foreign key (depends_on_id) references public.project_tasks (id) on delete restrict;
create index if not exists project_tasks_depends_on_id_idx on public.project_tasks (depends_on_id);
create index if not exists project_tasks_deleted_at_idx on public.project_tasks (deleted_at);
create index if not exists project_tasks_updated_at_idx on public.project_tasks (updated_at);
create index if not exists project_tasks_title_trgm_idx on public.project_tasks using gin (title gin_trgm_ops);
create trigger project_tasks_set_updated_at before update on public.project_tasks for each row execute function public.set_updated_at();
alter table public.installations add constraint installations_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.installations add constraint installations_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists installations_project_id_idx on public.installations (project_id);
alter table public.installations add constraint installations_team_lead_id_fkey foreign key (team_lead_id) references public.employees (id) on delete restrict;
create index if not exists installations_team_lead_id_idx on public.installations (team_lead_id);
create index if not exists installations_deleted_at_idx on public.installations (deleted_at);
create index if not exists installations_updated_at_idx on public.installations (updated_at);
create index if not exists installations_scheduled_date_idx on public.installations (scheduled_date);
create index if not exists installations_status_idx on public.installations (status);
create trigger installations_set_updated_at before update on public.installations for each row execute function public.set_updated_at();
alter table public.after_sales_tickets add constraint after_sales_tickets_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.after_sales_tickets add constraint after_sales_tickets_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists after_sales_tickets_project_id_idx on public.after_sales_tickets (project_id);
alter table public.after_sales_tickets add constraint after_sales_tickets_client_id_fkey foreign key (client_id) references public.clients (id) on delete restrict;
create index if not exists after_sales_tickets_client_id_idx on public.after_sales_tickets (client_id);
alter table public.after_sales_tickets add constraint after_sales_tickets_assigned_to_fkey foreign key (assigned_to) references public.employees (id) on delete restrict;
create index if not exists after_sales_tickets_assigned_to_idx on public.after_sales_tickets (assigned_to);
create index if not exists after_sales_tickets_deleted_at_idx on public.after_sales_tickets (deleted_at);
create index if not exists after_sales_tickets_updated_at_idx on public.after_sales_tickets (updated_at);
create index if not exists after_sales_tickets_status_idx on public.after_sales_tickets (status);
create index if not exists after_sales_tickets_number_trgm_idx on public.after_sales_tickets using gin (number gin_trgm_ops);
create index if not exists after_sales_tickets_title_trgm_idx on public.after_sales_tickets using gin (title gin_trgm_ops);
create unique index if not exists after_sales_tickets_number_key on public.after_sales_tickets (number) where deleted_at is null;
create trigger after_sales_tickets_set_updated_at before update on public.after_sales_tickets for each row execute function public.set_updated_at();
alter table public.materials add constraint materials_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists materials_deleted_at_idx on public.materials (deleted_at);
create index if not exists materials_updated_at_idx on public.materials (updated_at);
create index if not exists materials_family_idx on public.materials (family);
create index if not exists materials_code_trgm_idx on public.materials using gin (code gin_trgm_ops);
create index if not exists materials_name_trgm_idx on public.materials using gin (name gin_trgm_ops);
create index if not exists materials_origin_trgm_idx on public.materials using gin (origin gin_trgm_ops);
create unique index if not exists materials_code_key on public.materials (code) where deleted_at is null;
create trigger materials_set_updated_at before update on public.materials for each row execute function public.set_updated_at();
alter table public.warehouses_locations add constraint warehouses_locations_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists warehouses_locations_deleted_at_idx on public.warehouses_locations (deleted_at);
create index if not exists warehouses_locations_updated_at_idx on public.warehouses_locations (updated_at);
create index if not exists warehouses_locations_code_trgm_idx on public.warehouses_locations using gin (code gin_trgm_ops);
create index if not exists warehouses_locations_name_trgm_idx on public.warehouses_locations using gin (name gin_trgm_ops);
create unique index if not exists warehouses_locations_code_key on public.warehouses_locations (code) where deleted_at is null;
create trigger warehouses_locations_set_updated_at before update on public.warehouses_locations for each row execute function public.set_updated_at();
alter table public.blocks add constraint blocks_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.blocks add constraint blocks_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists blocks_material_id_idx on public.blocks (material_id);
alter table public.blocks add constraint blocks_supplier_id_fkey foreign key (supplier_id) references public.suppliers (id) on delete restrict;
create index if not exists blocks_supplier_id_idx on public.blocks (supplier_id);
alter table public.blocks add constraint blocks_location_id_fkey foreign key (location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists blocks_location_id_idx on public.blocks (location_id);
create index if not exists blocks_deleted_at_idx on public.blocks (deleted_at);
create index if not exists blocks_updated_at_idx on public.blocks (updated_at);
create index if not exists blocks_status_idx on public.blocks (status);
create index if not exists blocks_code_trgm_idx on public.blocks using gin (code gin_trgm_ops);
create index if not exists blocks_lot_trgm_idx on public.blocks using gin (lot gin_trgm_ops);
create unique index if not exists blocks_code_key on public.blocks (code) where deleted_at is null;
create trigger blocks_set_updated_at before update on public.blocks for each row execute function public.set_updated_at();
alter table public.slabs add constraint slabs_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.slabs add constraint slabs_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists slabs_material_id_idx on public.slabs (material_id);
alter table public.slabs add constraint slabs_block_id_fkey foreign key (block_id) references public.blocks (id) on delete restrict;
create index if not exists slabs_block_id_idx on public.slabs (block_id);
alter table public.slabs add constraint slabs_location_id_fkey foreign key (location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists slabs_location_id_idx on public.slabs (location_id);
alter table public.slabs add constraint slabs_reserved_project_id_fkey foreign key (reserved_project_id) references public.projects (id) on delete restrict;
create index if not exists slabs_reserved_project_id_idx on public.slabs (reserved_project_id);
create index if not exists slabs_deleted_at_idx on public.slabs (deleted_at);
create index if not exists slabs_updated_at_idx on public.slabs (updated_at);
create index if not exists slabs_status_idx on public.slabs (status);
create index if not exists slabs_code_trgm_idx on public.slabs using gin (code gin_trgm_ops);
create index if not exists slabs_lot_trgm_idx on public.slabs using gin (lot gin_trgm_ops);
create unique index if not exists slabs_code_key on public.slabs (code) where deleted_at is null;
create trigger slabs_set_updated_at before update on public.slabs for each row execute function public.set_updated_at();
alter table public.offcuts add constraint offcuts_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.offcuts add constraint offcuts_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists offcuts_material_id_idx on public.offcuts (material_id);
alter table public.offcuts add constraint offcuts_slab_id_fkey foreign key (slab_id) references public.slabs (id) on delete restrict;
create index if not exists offcuts_slab_id_idx on public.offcuts (slab_id);
alter table public.offcuts add constraint offcuts_location_id_fkey foreign key (location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists offcuts_location_id_idx on public.offcuts (location_id);
create index if not exists offcuts_deleted_at_idx on public.offcuts (deleted_at);
create index if not exists offcuts_updated_at_idx on public.offcuts (updated_at);
create index if not exists offcuts_status_idx on public.offcuts (status);
create index if not exists offcuts_length_mm_idx on public.offcuts (length_mm);
create index if not exists offcuts_width_mm_idx on public.offcuts (width_mm);
create index if not exists offcuts_code_trgm_idx on public.offcuts using gin (code gin_trgm_ops);
create unique index if not exists offcuts_code_key on public.offcuts (code) where deleted_at is null;
create trigger offcuts_set_updated_at before update on public.offcuts for each row execute function public.set_updated_at();
alter table public.consumables add constraint consumables_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.consumables add constraint consumables_supplier_id_fkey foreign key (supplier_id) references public.suppliers (id) on delete restrict;
create index if not exists consumables_supplier_id_idx on public.consumables (supplier_id);
alter table public.consumables add constraint consumables_location_id_fkey foreign key (location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists consumables_location_id_idx on public.consumables (location_id);
create index if not exists consumables_deleted_at_idx on public.consumables (deleted_at);
create index if not exists consumables_updated_at_idx on public.consumables (updated_at);
create index if not exists consumables_category_idx on public.consumables (category);
create index if not exists consumables_code_trgm_idx on public.consumables using gin (code gin_trgm_ops);
create index if not exists consumables_name_trgm_idx on public.consumables using gin (name gin_trgm_ops);
create unique index if not exists consumables_code_key on public.consumables (code) where deleted_at is null;
create trigger consumables_set_updated_at before update on public.consumables for each row execute function public.set_updated_at();
alter table public.stock_movements add constraint stock_movements_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.stock_movements add constraint stock_movements_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists stock_movements_material_id_idx on public.stock_movements (material_id);
alter table public.stock_movements add constraint stock_movements_from_location_id_fkey foreign key (from_location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists stock_movements_from_location_id_idx on public.stock_movements (from_location_id);
alter table public.stock_movements add constraint stock_movements_to_location_id_fkey foreign key (to_location_id) references public.warehouses_locations (id) on delete restrict;
create index if not exists stock_movements_to_location_id_idx on public.stock_movements (to_location_id);
alter table public.stock_movements add constraint stock_movements_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists stock_movements_project_id_idx on public.stock_movements (project_id);
create index if not exists stock_movements_deleted_at_idx on public.stock_movements (deleted_at);
create index if not exists stock_movements_updated_at_idx on public.stock_movements (updated_at);
create index if not exists stock_movements_type_idx on public.stock_movements (type);
create index if not exists stock_movements_item_type_idx on public.stock_movements (item_type);
create index if not exists stock_movements_item_id_idx on public.stock_movements (item_id);
create index if not exists stock_movements_moved_at_idx on public.stock_movements (moved_at);
create index if not exists stock_movements_reference_trgm_idx on public.stock_movements using gin (reference gin_trgm_ops);
create trigger stock_movements_set_updated_at before update on public.stock_movements for each row execute function public.set_updated_at();
alter table public.suppliers add constraint suppliers_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists suppliers_deleted_at_idx on public.suppliers (deleted_at);
create index if not exists suppliers_updated_at_idx on public.suppliers (updated_at);
create index if not exists suppliers_code_trgm_idx on public.suppliers using gin (code gin_trgm_ops);
create index if not exists suppliers_name_trgm_idx on public.suppliers using gin (name gin_trgm_ops);
create index if not exists suppliers_country_trgm_idx on public.suppliers using gin (country gin_trgm_ops);
create index if not exists suppliers_contact_name_trgm_idx on public.suppliers using gin (contact_name gin_trgm_ops);
create unique index if not exists suppliers_code_key on public.suppliers (code) where deleted_at is null;
create trigger suppliers_set_updated_at before update on public.suppliers for each row execute function public.set_updated_at();
alter table public.purchase_orders add constraint purchase_orders_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.purchase_orders add constraint purchase_orders_supplier_id_fkey foreign key (supplier_id) references public.suppliers (id) on delete restrict;
create index if not exists purchase_orders_supplier_id_idx on public.purchase_orders (supplier_id);
create index if not exists purchase_orders_deleted_at_idx on public.purchase_orders (deleted_at);
create index if not exists purchase_orders_updated_at_idx on public.purchase_orders (updated_at);
create index if not exists purchase_orders_status_idx on public.purchase_orders (status);
create index if not exists purchase_orders_order_date_idx on public.purchase_orders (order_date);
create index if not exists purchase_orders_number_trgm_idx on public.purchase_orders using gin (number gin_trgm_ops);
create index if not exists purchase_orders_container_number_trgm_idx on public.purchase_orders using gin (container_number gin_trgm_ops);
create unique index if not exists purchase_orders_number_key on public.purchase_orders (number) where deleted_at is null;
create trigger purchase_orders_set_updated_at before update on public.purchase_orders for each row execute function public.set_updated_at();
alter table public.po_lines add constraint po_lines_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.po_lines add constraint po_lines_purchase_order_id_fkey foreign key (purchase_order_id) references public.purchase_orders (id) on delete restrict;
create index if not exists po_lines_purchase_order_id_idx on public.po_lines (purchase_order_id);
alter table public.po_lines add constraint po_lines_material_id_fkey foreign key (material_id) references public.materials (id) on delete restrict;
create index if not exists po_lines_material_id_idx on public.po_lines (material_id);
alter table public.po_lines add constraint po_lines_consumable_id_fkey foreign key (consumable_id) references public.consumables (id) on delete restrict;
create index if not exists po_lines_consumable_id_idx on public.po_lines (consumable_id);
create index if not exists po_lines_deleted_at_idx on public.po_lines (deleted_at);
create index if not exists po_lines_updated_at_idx on public.po_lines (updated_at);
create trigger po_lines_set_updated_at before update on public.po_lines for each row execute function public.set_updated_at();
alter table public.receptions add constraint receptions_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.receptions add constraint receptions_purchase_order_id_fkey foreign key (purchase_order_id) references public.purchase_orders (id) on delete restrict;
create index if not exists receptions_purchase_order_id_idx on public.receptions (purchase_order_id);
alter table public.receptions add constraint receptions_received_by_fkey foreign key (received_by) references public.employees (id) on delete restrict;
create index if not exists receptions_received_by_idx on public.receptions (received_by);
create index if not exists receptions_deleted_at_idx on public.receptions (deleted_at);
create index if not exists receptions_updated_at_idx on public.receptions (updated_at);
create index if not exists receptions_received_at_idx on public.receptions (received_at);
create trigger receptions_set_updated_at before update on public.receptions for each row execute function public.set_updated_at();
alter table public.supplier_invoices add constraint supplier_invoices_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.supplier_invoices add constraint supplier_invoices_supplier_id_fkey foreign key (supplier_id) references public.suppliers (id) on delete restrict;
create index if not exists supplier_invoices_supplier_id_idx on public.supplier_invoices (supplier_id);
alter table public.supplier_invoices add constraint supplier_invoices_purchase_order_id_fkey foreign key (purchase_order_id) references public.purchase_orders (id) on delete restrict;
create index if not exists supplier_invoices_purchase_order_id_idx on public.supplier_invoices (purchase_order_id);
create index if not exists supplier_invoices_deleted_at_idx on public.supplier_invoices (deleted_at);
create index if not exists supplier_invoices_updated_at_idx on public.supplier_invoices (updated_at);
create index if not exists supplier_invoices_status_idx on public.supplier_invoices (status);
create index if not exists supplier_invoices_due_date_idx on public.supplier_invoices (due_date);
create index if not exists supplier_invoices_number_trgm_idx on public.supplier_invoices using gin (number gin_trgm_ops);
create trigger supplier_invoices_set_updated_at before update on public.supplier_invoices for each row execute function public.set_updated_at();
alter table public.work_orders add constraint work_orders_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.work_orders add constraint work_orders_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists work_orders_project_id_idx on public.work_orders (project_id);
alter table public.work_orders add constraint work_orders_order_id_fkey foreign key (order_id) references public.orders (id) on delete restrict;
create index if not exists work_orders_order_id_idx on public.work_orders (order_id);
create index if not exists work_orders_deleted_at_idx on public.work_orders (deleted_at);
create index if not exists work_orders_updated_at_idx on public.work_orders (updated_at);
create index if not exists work_orders_status_idx on public.work_orders (status);
create index if not exists work_orders_planned_start_idx on public.work_orders (planned_start);
create index if not exists work_orders_number_trgm_idx on public.work_orders using gin (number gin_trgm_ops);
create unique index if not exists work_orders_number_key on public.work_orders (number) where deleted_at is null;
create trigger work_orders_set_updated_at before update on public.work_orders for each row execute function public.set_updated_at();
alter table public.operations add constraint operations_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.operations add constraint operations_work_order_id_fkey foreign key (work_order_id) references public.work_orders (id) on delete restrict;
create index if not exists operations_work_order_id_idx on public.operations (work_order_id);
alter table public.operations add constraint operations_machine_id_fkey foreign key (machine_id) references public.machines (id) on delete restrict;
create index if not exists operations_machine_id_idx on public.operations (machine_id);
alter table public.operations add constraint operations_operator_id_fkey foreign key (operator_id) references public.employees (id) on delete restrict;
create index if not exists operations_operator_id_idx on public.operations (operator_id);
create index if not exists operations_deleted_at_idx on public.operations (deleted_at);
create index if not exists operations_updated_at_idx on public.operations (updated_at);
create index if not exists operations_status_idx on public.operations (status);
create index if not exists operations_type_idx on public.operations (type);
create trigger operations_set_updated_at before update on public.operations for each row execute function public.set_updated_at();
alter table public.machines add constraint machines_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists machines_deleted_at_idx on public.machines (deleted_at);
create index if not exists machines_updated_at_idx on public.machines (updated_at);
create index if not exists machines_type_idx on public.machines (type);
create index if not exists machines_status_idx on public.machines (status);
create index if not exists machines_code_trgm_idx on public.machines using gin (code gin_trgm_ops);
create index if not exists machines_name_trgm_idx on public.machines using gin (name gin_trgm_ops);
create index if not exists machines_brand_trgm_idx on public.machines using gin (brand gin_trgm_ops);
create unique index if not exists machines_code_key on public.machines (code) where deleted_at is null;
create trigger machines_set_updated_at before update on public.machines for each row execute function public.set_updated_at();
alter table public.maintenance add constraint maintenance_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.maintenance add constraint maintenance_machine_id_fkey foreign key (machine_id) references public.machines (id) on delete restrict;
create index if not exists maintenance_machine_id_idx on public.maintenance (machine_id);
create index if not exists maintenance_deleted_at_idx on public.maintenance (deleted_at);
create index if not exists maintenance_updated_at_idx on public.maintenance (updated_at);
create index if not exists maintenance_scheduled_date_idx on public.maintenance (scheduled_date);
create index if not exists maintenance_status_idx on public.maintenance (status);
create trigger maintenance_set_updated_at before update on public.maintenance for each row execute function public.set_updated_at();
alter table public.time_entries add constraint time_entries_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.time_entries add constraint time_entries_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists time_entries_employee_id_idx on public.time_entries (employee_id);
alter table public.time_entries add constraint time_entries_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists time_entries_project_id_idx on public.time_entries (project_id);
alter table public.time_entries add constraint time_entries_operation_id_fkey foreign key (operation_id) references public.operations (id) on delete restrict;
create index if not exists time_entries_operation_id_idx on public.time_entries (operation_id);
create index if not exists time_entries_deleted_at_idx on public.time_entries (deleted_at);
create index if not exists time_entries_updated_at_idx on public.time_entries (updated_at);
create index if not exists time_entries_work_date_idx on public.time_entries (work_date);
create trigger time_entries_set_updated_at before update on public.time_entries for each row execute function public.set_updated_at();
alter table public.non_conformities add constraint non_conformities_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.non_conformities add constraint non_conformities_work_order_id_fkey foreign key (work_order_id) references public.work_orders (id) on delete restrict;
create index if not exists non_conformities_work_order_id_idx on public.non_conformities (work_order_id);
alter table public.non_conformities add constraint non_conformities_slab_id_fkey foreign key (slab_id) references public.slabs (id) on delete restrict;
create index if not exists non_conformities_slab_id_idx on public.non_conformities (slab_id);
alter table public.non_conformities add constraint non_conformities_responsible_id_fkey foreign key (responsible_id) references public.employees (id) on delete restrict;
create index if not exists non_conformities_responsible_id_idx on public.non_conformities (responsible_id);
create index if not exists non_conformities_deleted_at_idx on public.non_conformities (deleted_at);
create index if not exists non_conformities_updated_at_idx on public.non_conformities (updated_at);
create index if not exists non_conformities_detected_at_idx on public.non_conformities (detected_at);
create index if not exists non_conformities_type_idx on public.non_conformities (type);
create trigger non_conformities_set_updated_at before update on public.non_conformities for each row execute function public.set_updated_at();
alter table public.departments add constraint departments_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.departments add constraint departments_manager_id_fkey foreign key (manager_id) references public.employees (id) on delete restrict;
create index if not exists departments_manager_id_idx on public.departments (manager_id);
alter table public.departments add constraint departments_parent_id_fkey foreign key (parent_id) references public.departments (id) on delete restrict;
create index if not exists departments_parent_id_idx on public.departments (parent_id);
create index if not exists departments_deleted_at_idx on public.departments (deleted_at);
create index if not exists departments_updated_at_idx on public.departments (updated_at);
create index if not exists departments_code_trgm_idx on public.departments using gin (code gin_trgm_ops);
create index if not exists departments_name_trgm_idx on public.departments using gin (name gin_trgm_ops);
create unique index if not exists departments_code_key on public.departments (code) where deleted_at is null;
create trigger departments_set_updated_at before update on public.departments for each row execute function public.set_updated_at();
alter table public.positions add constraint positions_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.positions add constraint positions_department_id_fkey foreign key (department_id) references public.departments (id) on delete restrict;
create index if not exists positions_department_id_idx on public.positions (department_id);
create index if not exists positions_deleted_at_idx on public.positions (deleted_at);
create index if not exists positions_updated_at_idx on public.positions (updated_at);
create index if not exists positions_title_trgm_idx on public.positions using gin (title gin_trgm_ops);
create trigger positions_set_updated_at before update on public.positions for each row execute function public.set_updated_at();
alter table public.employees add constraint employees_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.employees add constraint employees_position_id_fkey foreign key (position_id) references public.positions (id) on delete restrict;
create index if not exists employees_position_id_idx on public.employees (position_id);
alter table public.employees add constraint employees_department_id_fkey foreign key (department_id) references public.departments (id) on delete restrict;
create index if not exists employees_department_id_idx on public.employees (department_id);
alter table public.employees add constraint employees_manager_id_fkey foreign key (manager_id) references public.employees (id) on delete restrict;
create index if not exists employees_manager_id_idx on public.employees (manager_id);
create index if not exists employees_deleted_at_idx on public.employees (deleted_at);
create index if not exists employees_updated_at_idx on public.employees (updated_at);
create index if not exists employees_status_idx on public.employees (status);
create index if not exists employees_contract_type_idx on public.employees (contract_type);
create index if not exists employees_matricule_trgm_idx on public.employees using gin (matricule gin_trgm_ops);
create index if not exists employees_first_name_trgm_idx on public.employees using gin (first_name gin_trgm_ops);
create index if not exists employees_last_name_trgm_idx on public.employees using gin (last_name gin_trgm_ops);
create index if not exists employees_phone_trgm_idx on public.employees using gin (phone gin_trgm_ops);
create unique index if not exists employees_matricule_key on public.employees (matricule) where deleted_at is null;
create unique index if not exists employees_qr_code_key on public.employees (qr_code) where deleted_at is null;
create trigger employees_set_updated_at before update on public.employees for each row execute function public.set_updated_at();
alter table public.contracts add constraint contracts_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.contracts add constraint contracts_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists contracts_employee_id_idx on public.contracts (employee_id);
create index if not exists contracts_deleted_at_idx on public.contracts (deleted_at);
create index if not exists contracts_updated_at_idx on public.contracts (updated_at);
create index if not exists contracts_status_idx on public.contracts (status);
create index if not exists contracts_end_date_idx on public.contracts (end_date);
create trigger contracts_set_updated_at before update on public.contracts for each row execute function public.set_updated_at();
alter table public.attendances add constraint attendances_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.attendances add constraint attendances_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists attendances_employee_id_idx on public.attendances (employee_id);
create index if not exists attendances_deleted_at_idx on public.attendances (deleted_at);
create index if not exists attendances_updated_at_idx on public.attendances (updated_at);
create index if not exists attendances_work_date_idx on public.attendances (work_date);
create index if not exists attendances_status_idx on public.attendances (status);
create unique index if not exists attendances_employee_id_work_date_key on public.attendances (employee_id, work_date) where deleted_at is null;
create trigger attendances_set_updated_at before update on public.attendances for each row execute function public.set_updated_at();
alter table public.leaves add constraint leaves_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.leaves add constraint leaves_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists leaves_employee_id_idx on public.leaves (employee_id);
alter table public.leaves add constraint leaves_approved_by_fkey foreign key (approved_by) references public.users (id) on delete restrict;
create index if not exists leaves_approved_by_idx on public.leaves (approved_by);
create index if not exists leaves_deleted_at_idx on public.leaves (deleted_at);
create index if not exists leaves_updated_at_idx on public.leaves (updated_at);
create index if not exists leaves_status_idx on public.leaves (status);
create index if not exists leaves_start_date_idx on public.leaves (start_date);
create trigger leaves_set_updated_at before update on public.leaves for each row execute function public.set_updated_at();
alter table public.leave_balances add constraint leave_balances_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.leave_balances add constraint leave_balances_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists leave_balances_employee_id_idx on public.leave_balances (employee_id);
create index if not exists leave_balances_deleted_at_idx on public.leave_balances (deleted_at);
create index if not exists leave_balances_updated_at_idx on public.leave_balances (updated_at);
create unique index if not exists leave_balances_employee_id_year_key on public.leave_balances (employee_id, year) where deleted_at is null;
create trigger leave_balances_set_updated_at before update on public.leave_balances for each row execute function public.set_updated_at();
alter table public.payroll_runs add constraint payroll_runs_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.payroll_runs add constraint payroll_runs_validated_by_fkey foreign key (validated_by) references public.users (id) on delete restrict;
create index if not exists payroll_runs_validated_by_idx on public.payroll_runs (validated_by);
create index if not exists payroll_runs_deleted_at_idx on public.payroll_runs (deleted_at);
create index if not exists payroll_runs_updated_at_idx on public.payroll_runs (updated_at);
create unique index if not exists payroll_runs_period_key on public.payroll_runs (period) where deleted_at is null;
create trigger payroll_runs_set_updated_at before update on public.payroll_runs for each row execute function public.set_updated_at();
alter table public.payslips add constraint payslips_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.payslips add constraint payslips_payroll_run_id_fkey foreign key (payroll_run_id) references public.payroll_runs (id) on delete restrict;
create index if not exists payslips_payroll_run_id_idx on public.payslips (payroll_run_id);
alter table public.payslips add constraint payslips_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists payslips_employee_id_idx on public.payslips (employee_id);
create index if not exists payslips_deleted_at_idx on public.payslips (deleted_at);
create index if not exists payslips_updated_at_idx on public.payslips (updated_at);
create unique index if not exists payslips_payroll_run_id_employee_id_key on public.payslips (payroll_run_id, employee_id) where deleted_at is null;
create trigger payslips_set_updated_at before update on public.payslips for each row execute function public.set_updated_at();
alter table public.payslip_items add constraint payslip_items_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.payslip_items add constraint payslip_items_payslip_id_fkey foreign key (payslip_id) references public.payslips (id) on delete restrict;
create index if not exists payslip_items_payslip_id_idx on public.payslip_items (payslip_id);
create index if not exists payslip_items_deleted_at_idx on public.payslip_items (deleted_at);
create index if not exists payslip_items_updated_at_idx on public.payslip_items (updated_at);
create trigger payslip_items_set_updated_at before update on public.payslip_items for each row execute function public.set_updated_at();
alter table public.advances_loans add constraint advances_loans_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.advances_loans add constraint advances_loans_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists advances_loans_employee_id_idx on public.advances_loans (employee_id);
create index if not exists advances_loans_deleted_at_idx on public.advances_loans (deleted_at);
create index if not exists advances_loans_updated_at_idx on public.advances_loans (updated_at);
create index if not exists advances_loans_status_idx on public.advances_loans (status);
create trigger advances_loans_set_updated_at before update on public.advances_loans for each row execute function public.set_updated_at();
alter table public.ppe_issues add constraint ppe_issues_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.ppe_issues add constraint ppe_issues_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists ppe_issues_employee_id_idx on public.ppe_issues (employee_id);
create index if not exists ppe_issues_deleted_at_idx on public.ppe_issues (deleted_at);
create index if not exists ppe_issues_updated_at_idx on public.ppe_issues (updated_at);
create index if not exists ppe_issues_expiry_date_idx on public.ppe_issues (expiry_date);
create trigger ppe_issues_set_updated_at before update on public.ppe_issues for each row execute function public.set_updated_at();
alter table public.trainings add constraint trainings_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.trainings add constraint trainings_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists trainings_employee_id_idx on public.trainings (employee_id);
create index if not exists trainings_deleted_at_idx on public.trainings (deleted_at);
create index if not exists trainings_updated_at_idx on public.trainings (updated_at);
create index if not exists trainings_expires_at_idx on public.trainings (expires_at);
create index if not exists trainings_title_trgm_idx on public.trainings using gin (title gin_trgm_ops);
create trigger trainings_set_updated_at before update on public.trainings for each row execute function public.set_updated_at();
alter table public.medical_visits add constraint medical_visits_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.medical_visits add constraint medical_visits_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists medical_visits_employee_id_idx on public.medical_visits (employee_id);
create index if not exists medical_visits_deleted_at_idx on public.medical_visits (deleted_at);
create index if not exists medical_visits_updated_at_idx on public.medical_visits (updated_at);
create index if not exists medical_visits_next_visit_date_idx on public.medical_visits (next_visit_date);
create trigger medical_visits_set_updated_at before update on public.medical_visits for each row execute function public.set_updated_at();
alter table public.incidents add constraint incidents_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.incidents add constraint incidents_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists incidents_employee_id_idx on public.incidents (employee_id);
create index if not exists incidents_deleted_at_idx on public.incidents (deleted_at);
create index if not exists incidents_updated_at_idx on public.incidents (updated_at);
create index if not exists incidents_occurred_at_idx on public.incidents (occurred_at);
create trigger incidents_set_updated_at before update on public.incidents for each row execute function public.set_updated_at();
alter table public.evaluations add constraint evaluations_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.evaluations add constraint evaluations_employee_id_fkey foreign key (employee_id) references public.employees (id) on delete restrict;
create index if not exists evaluations_employee_id_idx on public.evaluations (employee_id);
alter table public.evaluations add constraint evaluations_evaluator_id_fkey foreign key (evaluator_id) references public.employees (id) on delete restrict;
create index if not exists evaluations_evaluator_id_idx on public.evaluations (evaluator_id);
create index if not exists evaluations_deleted_at_idx on public.evaluations (deleted_at);
create index if not exists evaluations_updated_at_idx on public.evaluations (updated_at);
create unique index if not exists evaluations_employee_id_year_key on public.evaluations (employee_id, year) where deleted_at is null;
create trigger evaluations_set_updated_at before update on public.evaluations for each row execute function public.set_updated_at();
alter table public.cash_accounts add constraint cash_accounts_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
create index if not exists cash_accounts_deleted_at_idx on public.cash_accounts (deleted_at);
create index if not exists cash_accounts_updated_at_idx on public.cash_accounts (updated_at);
create index if not exists cash_accounts_name_trgm_idx on public.cash_accounts using gin (name gin_trgm_ops);
create index if not exists cash_accounts_bank_name_trgm_idx on public.cash_accounts using gin (bank_name gin_trgm_ops);
create trigger cash_accounts_set_updated_at before update on public.cash_accounts for each row execute function public.set_updated_at();
alter table public.transactions add constraint transactions_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.transactions add constraint transactions_cash_account_id_fkey foreign key (cash_account_id) references public.cash_accounts (id) on delete restrict;
create index if not exists transactions_cash_account_id_idx on public.transactions (cash_account_id);
alter table public.transactions add constraint transactions_payment_id_fkey foreign key (payment_id) references public.payments (id) on delete restrict;
create index if not exists transactions_payment_id_idx on public.transactions (payment_id);
alter table public.transactions add constraint transactions_expense_id_fkey foreign key (expense_id) references public.expenses (id) on delete restrict;
create index if not exists transactions_expense_id_idx on public.transactions (expense_id);
alter table public.transactions add constraint transactions_supplier_invoice_id_fkey foreign key (supplier_invoice_id) references public.supplier_invoices (id) on delete restrict;
create index if not exists transactions_supplier_invoice_id_idx on public.transactions (supplier_invoice_id);
alter table public.transactions add constraint transactions_counterpart_account_id_fkey foreign key (counterpart_account_id) references public.cash_accounts (id) on delete restrict;
create index if not exists transactions_counterpart_account_id_idx on public.transactions (counterpart_account_id);
create index if not exists transactions_deleted_at_idx on public.transactions (deleted_at);
create index if not exists transactions_updated_at_idx on public.transactions (updated_at);
create index if not exists transactions_occurred_at_idx on public.transactions (occurred_at);
create index if not exists transactions_type_idx on public.transactions (type);
create index if not exists transactions_label_trgm_idx on public.transactions using gin (label gin_trgm_ops);
create index if not exists transactions_reference_trgm_idx on public.transactions using gin (reference gin_trgm_ops);
create trigger transactions_set_updated_at before update on public.transactions for each row execute function public.set_updated_at();
alter table public.expenses add constraint expenses_created_by_fkey foreign key (created_by) references public.users (id) on delete set null;
alter table public.expenses add constraint expenses_cash_account_id_fkey foreign key (cash_account_id) references public.cash_accounts (id) on delete restrict;
create index if not exists expenses_cash_account_id_idx on public.expenses (cash_account_id);
alter table public.expenses add constraint expenses_supplier_id_fkey foreign key (supplier_id) references public.suppliers (id) on delete restrict;
create index if not exists expenses_supplier_id_idx on public.expenses (supplier_id);
alter table public.expenses add constraint expenses_project_id_fkey foreign key (project_id) references public.projects (id) on delete restrict;
create index if not exists expenses_project_id_idx on public.expenses (project_id);
create index if not exists expenses_deleted_at_idx on public.expenses (deleted_at);
create index if not exists expenses_updated_at_idx on public.expenses (updated_at);
create index if not exists expenses_category_idx on public.expenses (category);
create index if not exists expenses_expense_date_idx on public.expenses (expense_date);
create index if not exists expenses_label_trgm_idx on public.expenses using gin (label gin_trgm_ops);
create index if not exists expenses_reference_trgm_idx on public.expenses using gin (reference gin_trgm_ops);
create trigger expenses_set_updated_at before update on public.expenses for each row execute function public.set_updated_at();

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

-- Row Level Security --------------------------------------------------------
alter table public.roles enable row level security;
create policy roles_select on public.roles for select to authenticated using (public.has_permission('system.roles.view') or id = public.current_role_id());
create policy roles_insert on public.roles for insert to authenticated with check (public.has_permission('system.roles.create'));
create policy roles_update on public.roles for update to authenticated using (public.has_permission('system.roles.update')) with check (public.has_permission('system.roles.update'));
create policy roles_delete on public.roles for delete to authenticated using (public.has_permission('system.roles.delete'));
create trigger roles_soft_delete before update of deleted_at on public.roles for each row execute function public.enforce_soft_delete('system.roles');
create trigger roles_audit after insert or update or delete on public.roles for each row execute function public.audit_row();
alter table public.permissions enable row level security;
create policy permissions_select on public.permissions for select to authenticated using (public.has_permission('system.roles.view'));
create policy permissions_insert on public.permissions for insert to authenticated with check (public.has_permission('system.roles.create'));
create policy permissions_update on public.permissions for update to authenticated using (public.has_permission('system.roles.update')) with check (public.has_permission('system.roles.update'));
create policy permissions_delete on public.permissions for delete to authenticated using (public.has_permission('system.roles.delete'));
create trigger permissions_soft_delete before update of deleted_at on public.permissions for each row execute function public.enforce_soft_delete('system.roles');
create trigger permissions_audit after insert or update or delete on public.permissions for each row execute function public.audit_row();
alter table public.users enable row level security;
create policy users_select on public.users for select to authenticated using (public.has_permission('system.users.view') or id = auth.uid());
create policy users_insert on public.users for insert to authenticated with check (public.has_permission('system.users.create'));
create policy users_update on public.users for update to authenticated using (public.has_permission('system.users.update') or id = auth.uid()) with check (public.has_permission('system.users.update') or id = auth.uid());
create policy users_delete on public.users for delete to authenticated using (public.has_permission('system.users.delete'));
create trigger users_soft_delete before update of deleted_at on public.users for each row execute function public.enforce_soft_delete('system.users');
create trigger users_audit after insert or update or delete on public.users for each row execute function public.audit_row();
alter table public.audit_logs enable row level security;
create policy audit_logs_select on public.audit_logs for select to authenticated using (public.has_permission('system.audit.view'));
alter table public.settings enable row level security;
create policy settings_select on public.settings for select to authenticated using (public.has_permission('system.settings.view') or true);
create policy settings_insert on public.settings for insert to authenticated with check (public.has_permission('system.settings.create'));
create policy settings_update on public.settings for update to authenticated using (public.has_permission('system.settings.update')) with check (public.has_permission('system.settings.update'));
create policy settings_delete on public.settings for delete to authenticated using (public.has_permission('system.settings.delete'));
create trigger settings_soft_delete before update of deleted_at on public.settings for each row execute function public.enforce_soft_delete('system.settings');
create trigger settings_audit after insert or update or delete on public.settings for each row execute function public.audit_row();
alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated using ((user_id is null or user_id = auth.uid()) and public.has_permission('notifications.view'));
create policy notifications_insert on public.notifications for insert to authenticated with check (public.has_permission('notifications.create'));
create policy notifications_update on public.notifications for update to authenticated using (user_id is null or user_id = auth.uid()) with check (public.has_permission('notifications.update'));
create policy notifications_delete on public.notifications for delete to authenticated using (public.has_permission('notifications.delete'));
alter table public.documents enable row level security;
create policy documents_select on public.documents for select to authenticated using (public.has_permission('documents.view'));
create policy documents_insert on public.documents for insert to authenticated with check (public.has_permission('documents.create'));
create policy documents_update on public.documents for update to authenticated using (public.has_permission('documents.update')) with check (public.has_permission('documents.update'));
create policy documents_delete on public.documents for delete to authenticated using (public.has_permission('documents.delete'));
create trigger documents_soft_delete before update of deleted_at on public.documents for each row execute function public.enforce_soft_delete('documents');
create trigger documents_audit after insert or update or delete on public.documents for each row execute function public.audit_row();
alter table public.clients enable row level security;
create policy clients_select on public.clients for select to authenticated using (public.has_permission('clients.view'));
create policy clients_insert on public.clients for insert to authenticated with check (public.has_permission('clients.create'));
create policy clients_update on public.clients for update to authenticated using (public.has_permission('clients.update')) with check (public.has_permission('clients.update'));
create policy clients_delete on public.clients for delete to authenticated using (public.has_permission('clients.delete'));
create trigger clients_soft_delete before update of deleted_at on public.clients for each row execute function public.enforce_soft_delete('clients');
create trigger clients_audit after insert or update or delete on public.clients for each row execute function public.audit_row();
alter table public.contacts enable row level security;
create policy contacts_select on public.contacts for select to authenticated using (public.has_permission('clients.view'));
create policy contacts_insert on public.contacts for insert to authenticated with check (public.has_permission('clients.create'));
create policy contacts_update on public.contacts for update to authenticated using (public.has_permission('clients.update')) with check (public.has_permission('clients.update'));
create policy contacts_delete on public.contacts for delete to authenticated using (public.has_permission('clients.delete'));
create trigger contacts_soft_delete before update of deleted_at on public.contacts for each row execute function public.enforce_soft_delete('clients');
create trigger contacts_audit after insert or update or delete on public.contacts for each row execute function public.audit_row();
alter table public.client_addresses enable row level security;
create policy client_addresses_select on public.client_addresses for select to authenticated using (public.has_permission('clients.view'));
create policy client_addresses_insert on public.client_addresses for insert to authenticated with check (public.has_permission('clients.create'));
create policy client_addresses_update on public.client_addresses for update to authenticated using (public.has_permission('clients.update')) with check (public.has_permission('clients.update'));
create policy client_addresses_delete on public.client_addresses for delete to authenticated using (public.has_permission('clients.delete'));
create trigger client_addresses_soft_delete before update of deleted_at on public.client_addresses for each row execute function public.enforce_soft_delete('clients');
create trigger client_addresses_audit after insert or update or delete on public.client_addresses for each row execute function public.audit_row();
alter table public.leads enable row level security;
create policy leads_select on public.leads for select to authenticated using (public.has_permission('leads.view'));
create policy leads_insert on public.leads for insert to authenticated with check (public.has_permission('leads.create'));
create policy leads_update on public.leads for update to authenticated using (public.has_permission('leads.update')) with check (public.has_permission('leads.update'));
create policy leads_delete on public.leads for delete to authenticated using (public.has_permission('leads.delete'));
create trigger leads_soft_delete before update of deleted_at on public.leads for each row execute function public.enforce_soft_delete('leads');
create trigger leads_audit after insert or update or delete on public.leads for each row execute function public.audit_row();
alter table public.activities enable row level security;
create policy activities_select on public.activities for select to authenticated using (public.has_permission('leads.view'));
create policy activities_insert on public.activities for insert to authenticated with check (public.has_permission('leads.create'));
create policy activities_update on public.activities for update to authenticated using (public.has_permission('leads.update')) with check (public.has_permission('leads.update'));
create policy activities_delete on public.activities for delete to authenticated using (public.has_permission('leads.delete'));
create trigger activities_soft_delete before update of deleted_at on public.activities for each row execute function public.enforce_soft_delete('leads');
create trigger activities_audit after insert or update or delete on public.activities for each row execute function public.audit_row();
alter table public.quotes enable row level security;
create policy quotes_select on public.quotes for select to authenticated using (public.has_permission('quotes.view'));
create policy quotes_insert on public.quotes for insert to authenticated with check (public.has_permission('quotes.create'));
create policy quotes_update on public.quotes for update to authenticated using (public.has_permission('quotes.update')) with check (public.has_permission('quotes.update'));
create policy quotes_delete on public.quotes for delete to authenticated using (public.has_permission('quotes.delete'));
create trigger quotes_soft_delete before update of deleted_at on public.quotes for each row execute function public.enforce_soft_delete('quotes');
create trigger quotes_audit after insert or update or delete on public.quotes for each row execute function public.audit_row();
alter table public.quote_lines enable row level security;
create policy quote_lines_select on public.quote_lines for select to authenticated using (public.has_permission('quotes.view'));
create policy quote_lines_insert on public.quote_lines for insert to authenticated with check (public.has_permission('quotes.create'));
create policy quote_lines_update on public.quote_lines for update to authenticated using (public.has_permission('quotes.update')) with check (public.has_permission('quotes.update'));
create policy quote_lines_delete on public.quote_lines for delete to authenticated using (public.has_permission('quotes.delete'));
create trigger quote_lines_soft_delete before update of deleted_at on public.quote_lines for each row execute function public.enforce_soft_delete('quotes');
create trigger quote_lines_audit after insert or update or delete on public.quote_lines for each row execute function public.audit_row();
alter table public.orders enable row level security;
create policy orders_select on public.orders for select to authenticated using (public.has_permission('orders.view'));
create policy orders_insert on public.orders for insert to authenticated with check (public.has_permission('orders.create'));
create policy orders_update on public.orders for update to authenticated using (public.has_permission('orders.update')) with check (public.has_permission('orders.update'));
create policy orders_delete on public.orders for delete to authenticated using (public.has_permission('orders.delete'));
create trigger orders_soft_delete before update of deleted_at on public.orders for each row execute function public.enforce_soft_delete('orders');
create trigger orders_audit after insert or update or delete on public.orders for each row execute function public.audit_row();
alter table public.invoices enable row level security;
create policy invoices_select on public.invoices for select to authenticated using (public.has_permission('invoices.view'));
create policy invoices_insert on public.invoices for insert to authenticated with check (public.has_permission('invoices.create'));
create policy invoices_update on public.invoices for update to authenticated using (public.has_permission('invoices.update')) with check (public.has_permission('invoices.update'));
create policy invoices_delete on public.invoices for delete to authenticated using (public.has_permission('invoices.delete'));
create trigger invoices_soft_delete before update of deleted_at on public.invoices for each row execute function public.enforce_soft_delete('invoices');
create trigger invoices_audit after insert or update or delete on public.invoices for each row execute function public.audit_row();
alter table public.invoice_lines enable row level security;
create policy invoice_lines_select on public.invoice_lines for select to authenticated using (public.has_permission('invoices.view'));
create policy invoice_lines_insert on public.invoice_lines for insert to authenticated with check (public.has_permission('invoices.create'));
create policy invoice_lines_update on public.invoice_lines for update to authenticated using (public.has_permission('invoices.update')) with check (public.has_permission('invoices.update'));
create policy invoice_lines_delete on public.invoice_lines for delete to authenticated using (public.has_permission('invoices.delete'));
create trigger invoice_lines_soft_delete before update of deleted_at on public.invoice_lines for each row execute function public.enforce_soft_delete('invoices');
create trigger invoice_lines_audit after insert or update or delete on public.invoice_lines for each row execute function public.audit_row();
alter table public.payments enable row level security;
create policy payments_select on public.payments for select to authenticated using (public.has_permission('payments.view'));
create policy payments_insert on public.payments for insert to authenticated with check (public.has_permission('payments.create'));
create policy payments_update on public.payments for update to authenticated using (public.has_permission('payments.update')) with check (public.has_permission('payments.update'));
create policy payments_delete on public.payments for delete to authenticated using (public.has_permission('payments.delete'));
create trigger payments_soft_delete before update of deleted_at on public.payments for each row execute function public.enforce_soft_delete('payments');
create trigger payments_audit after insert or update or delete on public.payments for each row execute function public.audit_row();
alter table public.credit_notes enable row level security;
create policy credit_notes_select on public.credit_notes for select to authenticated using (public.has_permission('invoices.view'));
create policy credit_notes_insert on public.credit_notes for insert to authenticated with check (public.has_permission('invoices.create'));
create policy credit_notes_update on public.credit_notes for update to authenticated using (public.has_permission('invoices.update')) with check (public.has_permission('invoices.update'));
create policy credit_notes_delete on public.credit_notes for delete to authenticated using (public.has_permission('invoices.delete'));
create trigger credit_notes_soft_delete before update of deleted_at on public.credit_notes for each row execute function public.enforce_soft_delete('invoices');
create trigger credit_notes_audit after insert or update or delete on public.credit_notes for each row execute function public.audit_row();
alter table public.projects enable row level security;
create policy projects_select on public.projects for select to authenticated using (public.has_permission('projects.view'));
create policy projects_insert on public.projects for insert to authenticated with check (public.has_permission('projects.create'));
create policy projects_update on public.projects for update to authenticated using (public.has_permission('projects.update')) with check (public.has_permission('projects.update'));
create policy projects_delete on public.projects for delete to authenticated using (public.has_permission('projects.delete'));
create trigger projects_soft_delete before update of deleted_at on public.projects for each row execute function public.enforce_soft_delete('projects');
create trigger projects_audit after insert or update or delete on public.projects for each row execute function public.audit_row();
alter table public.project_tasks enable row level security;
create policy project_tasks_select on public.project_tasks for select to authenticated using (public.has_permission('projects.view'));
create policy project_tasks_insert on public.project_tasks for insert to authenticated with check (public.has_permission('projects.create'));
create policy project_tasks_update on public.project_tasks for update to authenticated using (public.has_permission('projects.update')) with check (public.has_permission('projects.update'));
create policy project_tasks_delete on public.project_tasks for delete to authenticated using (public.has_permission('projects.delete'));
create trigger project_tasks_soft_delete before update of deleted_at on public.project_tasks for each row execute function public.enforce_soft_delete('projects');
create trigger project_tasks_audit after insert or update or delete on public.project_tasks for each row execute function public.audit_row();
alter table public.installations enable row level security;
create policy installations_select on public.installations for select to authenticated using (public.has_permission('projects.view'));
create policy installations_insert on public.installations for insert to authenticated with check (public.has_permission('projects.create'));
create policy installations_update on public.installations for update to authenticated using (public.has_permission('projects.update')) with check (public.has_permission('projects.update'));
create policy installations_delete on public.installations for delete to authenticated using (public.has_permission('projects.delete'));
create trigger installations_soft_delete before update of deleted_at on public.installations for each row execute function public.enforce_soft_delete('projects');
create trigger installations_audit after insert or update or delete on public.installations for each row execute function public.audit_row();
alter table public.after_sales_tickets enable row level security;
create policy after_sales_tickets_select on public.after_sales_tickets for select to authenticated using (public.has_permission('sav.view'));
create policy after_sales_tickets_insert on public.after_sales_tickets for insert to authenticated with check (public.has_permission('sav.create'));
create policy after_sales_tickets_update on public.after_sales_tickets for update to authenticated using (public.has_permission('sav.update')) with check (public.has_permission('sav.update'));
create policy after_sales_tickets_delete on public.after_sales_tickets for delete to authenticated using (public.has_permission('sav.delete'));
create trigger after_sales_tickets_soft_delete before update of deleted_at on public.after_sales_tickets for each row execute function public.enforce_soft_delete('sav');
create trigger after_sales_tickets_audit after insert or update or delete on public.after_sales_tickets for each row execute function public.audit_row();
alter table public.materials enable row level security;
create policy materials_select on public.materials for select to authenticated using (public.has_permission('stock.view'));
create policy materials_insert on public.materials for insert to authenticated with check (public.has_permission('stock.create'));
create policy materials_update on public.materials for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy materials_delete on public.materials for delete to authenticated using (public.has_permission('stock.delete'));
create trigger materials_soft_delete before update of deleted_at on public.materials for each row execute function public.enforce_soft_delete('stock');
create trigger materials_audit after insert or update or delete on public.materials for each row execute function public.audit_row();
alter table public.warehouses_locations enable row level security;
create policy warehouses_locations_select on public.warehouses_locations for select to authenticated using (public.has_permission('stock.view'));
create policy warehouses_locations_insert on public.warehouses_locations for insert to authenticated with check (public.has_permission('stock.create'));
create policy warehouses_locations_update on public.warehouses_locations for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy warehouses_locations_delete on public.warehouses_locations for delete to authenticated using (public.has_permission('stock.delete'));
create trigger warehouses_locations_soft_delete before update of deleted_at on public.warehouses_locations for each row execute function public.enforce_soft_delete('stock');
create trigger warehouses_locations_audit after insert or update or delete on public.warehouses_locations for each row execute function public.audit_row();
alter table public.blocks enable row level security;
create policy blocks_select on public.blocks for select to authenticated using (public.has_permission('stock.view'));
create policy blocks_insert on public.blocks for insert to authenticated with check (public.has_permission('stock.create'));
create policy blocks_update on public.blocks for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy blocks_delete on public.blocks for delete to authenticated using (public.has_permission('stock.delete'));
create trigger blocks_soft_delete before update of deleted_at on public.blocks for each row execute function public.enforce_soft_delete('stock');
create trigger blocks_audit after insert or update or delete on public.blocks for each row execute function public.audit_row();
alter table public.slabs enable row level security;
create policy slabs_select on public.slabs for select to authenticated using (public.has_permission('stock.view'));
create policy slabs_insert on public.slabs for insert to authenticated with check (public.has_permission('stock.create'));
create policy slabs_update on public.slabs for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy slabs_delete on public.slabs for delete to authenticated using (public.has_permission('stock.delete'));
create trigger slabs_soft_delete before update of deleted_at on public.slabs for each row execute function public.enforce_soft_delete('stock');
create trigger slabs_audit after insert or update or delete on public.slabs for each row execute function public.audit_row();
alter table public.offcuts enable row level security;
create policy offcuts_select on public.offcuts for select to authenticated using (public.has_permission('stock.view'));
create policy offcuts_insert on public.offcuts for insert to authenticated with check (public.has_permission('stock.create'));
create policy offcuts_update on public.offcuts for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy offcuts_delete on public.offcuts for delete to authenticated using (public.has_permission('stock.delete'));
create trigger offcuts_soft_delete before update of deleted_at on public.offcuts for each row execute function public.enforce_soft_delete('stock');
create trigger offcuts_audit after insert or update or delete on public.offcuts for each row execute function public.audit_row();
alter table public.consumables enable row level security;
create policy consumables_select on public.consumables for select to authenticated using (public.has_permission('stock.view'));
create policy consumables_insert on public.consumables for insert to authenticated with check (public.has_permission('stock.create'));
create policy consumables_update on public.consumables for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy consumables_delete on public.consumables for delete to authenticated using (public.has_permission('stock.delete'));
create trigger consumables_soft_delete before update of deleted_at on public.consumables for each row execute function public.enforce_soft_delete('stock');
create trigger consumables_audit after insert or update or delete on public.consumables for each row execute function public.audit_row();
alter table public.stock_movements enable row level security;
create policy stock_movements_select on public.stock_movements for select to authenticated using (public.has_permission('stock.view'));
create policy stock_movements_insert on public.stock_movements for insert to authenticated with check (public.has_permission('stock.create'));
create policy stock_movements_update on public.stock_movements for update to authenticated using (public.has_permission('stock.update')) with check (public.has_permission('stock.update'));
create policy stock_movements_delete on public.stock_movements for delete to authenticated using (public.has_permission('stock.delete'));
create trigger stock_movements_soft_delete before update of deleted_at on public.stock_movements for each row execute function public.enforce_soft_delete('stock');
create trigger stock_movements_audit after insert or update or delete on public.stock_movements for each row execute function public.audit_row();
alter table public.suppliers enable row level security;
create policy suppliers_select on public.suppliers for select to authenticated using (public.has_permission('suppliers.view'));
create policy suppliers_insert on public.suppliers for insert to authenticated with check (public.has_permission('suppliers.create'));
create policy suppliers_update on public.suppliers for update to authenticated using (public.has_permission('suppliers.update')) with check (public.has_permission('suppliers.update'));
create policy suppliers_delete on public.suppliers for delete to authenticated using (public.has_permission('suppliers.delete'));
create trigger suppliers_soft_delete before update of deleted_at on public.suppliers for each row execute function public.enforce_soft_delete('suppliers');
create trigger suppliers_audit after insert or update or delete on public.suppliers for each row execute function public.audit_row();
alter table public.purchase_orders enable row level security;
create policy purchase_orders_select on public.purchase_orders for select to authenticated using (public.has_permission('purchases.view'));
create policy purchase_orders_insert on public.purchase_orders for insert to authenticated with check (public.has_permission('purchases.create'));
create policy purchase_orders_update on public.purchase_orders for update to authenticated using (public.has_permission('purchases.update')) with check (public.has_permission('purchases.update'));
create policy purchase_orders_delete on public.purchase_orders for delete to authenticated using (public.has_permission('purchases.delete'));
create trigger purchase_orders_soft_delete before update of deleted_at on public.purchase_orders for each row execute function public.enforce_soft_delete('purchases');
create trigger purchase_orders_audit after insert or update or delete on public.purchase_orders for each row execute function public.audit_row();
alter table public.po_lines enable row level security;
create policy po_lines_select on public.po_lines for select to authenticated using (public.has_permission('purchases.view'));
create policy po_lines_insert on public.po_lines for insert to authenticated with check (public.has_permission('purchases.create'));
create policy po_lines_update on public.po_lines for update to authenticated using (public.has_permission('purchases.update')) with check (public.has_permission('purchases.update'));
create policy po_lines_delete on public.po_lines for delete to authenticated using (public.has_permission('purchases.delete'));
create trigger po_lines_soft_delete before update of deleted_at on public.po_lines for each row execute function public.enforce_soft_delete('purchases');
create trigger po_lines_audit after insert or update or delete on public.po_lines for each row execute function public.audit_row();
alter table public.receptions enable row level security;
create policy receptions_select on public.receptions for select to authenticated using (public.has_permission('purchases.view'));
create policy receptions_insert on public.receptions for insert to authenticated with check (public.has_permission('purchases.create'));
create policy receptions_update on public.receptions for update to authenticated using (public.has_permission('purchases.update')) with check (public.has_permission('purchases.update'));
create policy receptions_delete on public.receptions for delete to authenticated using (public.has_permission('purchases.delete'));
create trigger receptions_soft_delete before update of deleted_at on public.receptions for each row execute function public.enforce_soft_delete('purchases');
create trigger receptions_audit after insert or update or delete on public.receptions for each row execute function public.audit_row();
alter table public.supplier_invoices enable row level security;
create policy supplier_invoices_select on public.supplier_invoices for select to authenticated using (public.has_permission('purchases.view'));
create policy supplier_invoices_insert on public.supplier_invoices for insert to authenticated with check (public.has_permission('purchases.create'));
create policy supplier_invoices_update on public.supplier_invoices for update to authenticated using (public.has_permission('purchases.update')) with check (public.has_permission('purchases.update'));
create policy supplier_invoices_delete on public.supplier_invoices for delete to authenticated using (public.has_permission('purchases.delete'));
create trigger supplier_invoices_soft_delete before update of deleted_at on public.supplier_invoices for each row execute function public.enforce_soft_delete('purchases');
create trigger supplier_invoices_audit after insert or update or delete on public.supplier_invoices for each row execute function public.audit_row();
alter table public.work_orders enable row level security;
create policy work_orders_select on public.work_orders for select to authenticated using (public.has_permission('production.view'));
create policy work_orders_insert on public.work_orders for insert to authenticated with check (public.has_permission('production.create'));
create policy work_orders_update on public.work_orders for update to authenticated using (public.has_permission('production.update')) with check (public.has_permission('production.update'));
create policy work_orders_delete on public.work_orders for delete to authenticated using (public.has_permission('production.delete'));
create trigger work_orders_soft_delete before update of deleted_at on public.work_orders for each row execute function public.enforce_soft_delete('production');
create trigger work_orders_audit after insert or update or delete on public.work_orders for each row execute function public.audit_row();
alter table public.operations enable row level security;
create policy operations_select on public.operations for select to authenticated using (public.has_permission('production.view'));
create policy operations_insert on public.operations for insert to authenticated with check (public.has_permission('production.create'));
create policy operations_update on public.operations for update to authenticated using (public.has_permission('production.update')) with check (public.has_permission('production.update'));
create policy operations_delete on public.operations for delete to authenticated using (public.has_permission('production.delete'));
create trigger operations_soft_delete before update of deleted_at on public.operations for each row execute function public.enforce_soft_delete('production');
create trigger operations_audit after insert or update or delete on public.operations for each row execute function public.audit_row();
alter table public.machines enable row level security;
create policy machines_select on public.machines for select to authenticated using (public.has_permission('machines.view'));
create policy machines_insert on public.machines for insert to authenticated with check (public.has_permission('machines.create'));
create policy machines_update on public.machines for update to authenticated using (public.has_permission('machines.update')) with check (public.has_permission('machines.update'));
create policy machines_delete on public.machines for delete to authenticated using (public.has_permission('machines.delete'));
create trigger machines_soft_delete before update of deleted_at on public.machines for each row execute function public.enforce_soft_delete('machines');
create trigger machines_audit after insert or update or delete on public.machines for each row execute function public.audit_row();
alter table public.maintenance enable row level security;
create policy maintenance_select on public.maintenance for select to authenticated using (public.has_permission('machines.view'));
create policy maintenance_insert on public.maintenance for insert to authenticated with check (public.has_permission('machines.create'));
create policy maintenance_update on public.maintenance for update to authenticated using (public.has_permission('machines.update')) with check (public.has_permission('machines.update'));
create policy maintenance_delete on public.maintenance for delete to authenticated using (public.has_permission('machines.delete'));
create trigger maintenance_soft_delete before update of deleted_at on public.maintenance for each row execute function public.enforce_soft_delete('machines');
create trigger maintenance_audit after insert or update or delete on public.maintenance for each row execute function public.audit_row();
alter table public.time_entries enable row level security;
create policy time_entries_select on public.time_entries for select to authenticated using (public.has_permission('production.view'));
create policy time_entries_insert on public.time_entries for insert to authenticated with check (public.has_permission('production.create'));
create policy time_entries_update on public.time_entries for update to authenticated using (public.has_permission('production.update')) with check (public.has_permission('production.update'));
create policy time_entries_delete on public.time_entries for delete to authenticated using (public.has_permission('production.delete'));
create trigger time_entries_soft_delete before update of deleted_at on public.time_entries for each row execute function public.enforce_soft_delete('production');
create trigger time_entries_audit after insert or update or delete on public.time_entries for each row execute function public.audit_row();
alter table public.non_conformities enable row level security;
create policy non_conformities_select on public.non_conformities for select to authenticated using (public.has_permission('production.view'));
create policy non_conformities_insert on public.non_conformities for insert to authenticated with check (public.has_permission('production.create'));
create policy non_conformities_update on public.non_conformities for update to authenticated using (public.has_permission('production.update')) with check (public.has_permission('production.update'));
create policy non_conformities_delete on public.non_conformities for delete to authenticated using (public.has_permission('production.delete'));
create trigger non_conformities_soft_delete before update of deleted_at on public.non_conformities for each row execute function public.enforce_soft_delete('production');
create trigger non_conformities_audit after insert or update or delete on public.non_conformities for each row execute function public.audit_row();
alter table public.departments enable row level security;
create policy departments_select on public.departments for select to authenticated using (public.has_permission('hr.employees.view'));
create policy departments_insert on public.departments for insert to authenticated with check (public.has_permission('hr.employees.create'));
create policy departments_update on public.departments for update to authenticated using (public.has_permission('hr.employees.update')) with check (public.has_permission('hr.employees.update'));
create policy departments_delete on public.departments for delete to authenticated using (public.has_permission('hr.employees.delete'));
create trigger departments_soft_delete before update of deleted_at on public.departments for each row execute function public.enforce_soft_delete('hr.employees');
create trigger departments_audit after insert or update or delete on public.departments for each row execute function public.audit_row();
alter table public.positions enable row level security;
create policy positions_select on public.positions for select to authenticated using (public.has_permission('hr.employees.view'));
create policy positions_insert on public.positions for insert to authenticated with check (public.has_permission('hr.employees.create'));
create policy positions_update on public.positions for update to authenticated using (public.has_permission('hr.employees.update')) with check (public.has_permission('hr.employees.update'));
create policy positions_delete on public.positions for delete to authenticated using (public.has_permission('hr.employees.delete'));
create trigger positions_soft_delete before update of deleted_at on public.positions for each row execute function public.enforce_soft_delete('hr.employees');
create trigger positions_audit after insert or update or delete on public.positions for each row execute function public.audit_row();
alter table public.employees enable row level security;
create policy employees_select on public.employees for select to authenticated using (public.has_permission('hr.employees.view'));
create policy employees_insert on public.employees for insert to authenticated with check (public.has_permission('hr.employees.create'));
create policy employees_update on public.employees for update to authenticated using (public.has_permission('hr.employees.update')) with check (public.has_permission('hr.employees.update'));
create policy employees_delete on public.employees for delete to authenticated using (public.has_permission('hr.employees.delete'));
create trigger employees_soft_delete before update of deleted_at on public.employees for each row execute function public.enforce_soft_delete('hr.employees');
create trigger employees_audit after insert or update or delete on public.employees for each row execute function public.audit_row();
alter table public.contracts enable row level security;
create policy contracts_select on public.contracts for select to authenticated using (public.has_permission('hr.contracts.view'));
create policy contracts_insert on public.contracts for insert to authenticated with check (public.has_permission('hr.contracts.create'));
create policy contracts_update on public.contracts for update to authenticated using (public.has_permission('hr.contracts.update')) with check (public.has_permission('hr.contracts.update'));
create policy contracts_delete on public.contracts for delete to authenticated using (public.has_permission('hr.contracts.delete'));
create trigger contracts_soft_delete before update of deleted_at on public.contracts for each row execute function public.enforce_soft_delete('hr.contracts');
create trigger contracts_audit after insert or update or delete on public.contracts for each row execute function public.audit_row();
alter table public.attendances enable row level security;
create policy attendances_select on public.attendances for select to authenticated using (public.has_permission('hr.attendance.view'));
create policy attendances_insert on public.attendances for insert to authenticated with check (public.has_permission('hr.attendance.create'));
create policy attendances_update on public.attendances for update to authenticated using (public.has_permission('hr.attendance.update')) with check (public.has_permission('hr.attendance.update'));
create policy attendances_delete on public.attendances for delete to authenticated using (public.has_permission('hr.attendance.delete'));
create trigger attendances_soft_delete before update of deleted_at on public.attendances for each row execute function public.enforce_soft_delete('hr.attendance');
create trigger attendances_audit after insert or update or delete on public.attendances for each row execute function public.audit_row();
alter table public.leaves enable row level security;
create policy leaves_select on public.leaves for select to authenticated using (public.has_permission('hr.leaves.view'));
create policy leaves_insert on public.leaves for insert to authenticated with check (public.has_permission('hr.leaves.create'));
create policy leaves_update on public.leaves for update to authenticated using (public.has_permission('hr.leaves.update')) with check (public.has_permission('hr.leaves.update'));
create policy leaves_delete on public.leaves for delete to authenticated using (public.has_permission('hr.leaves.delete'));
create trigger leaves_soft_delete before update of deleted_at on public.leaves for each row execute function public.enforce_soft_delete('hr.leaves');
create trigger leaves_audit after insert or update or delete on public.leaves for each row execute function public.audit_row();
alter table public.leave_balances enable row level security;
create policy leave_balances_select on public.leave_balances for select to authenticated using (public.has_permission('hr.leaves.view'));
create policy leave_balances_insert on public.leave_balances for insert to authenticated with check (public.has_permission('hr.leaves.create'));
create policy leave_balances_update on public.leave_balances for update to authenticated using (public.has_permission('hr.leaves.update')) with check (public.has_permission('hr.leaves.update'));
create policy leave_balances_delete on public.leave_balances for delete to authenticated using (public.has_permission('hr.leaves.delete'));
create trigger leave_balances_soft_delete before update of deleted_at on public.leave_balances for each row execute function public.enforce_soft_delete('hr.leaves');
create trigger leave_balances_audit after insert or update or delete on public.leave_balances for each row execute function public.audit_row();
alter table public.payroll_runs enable row level security;
create policy payroll_runs_select on public.payroll_runs for select to authenticated using (public.has_permission('hr.payroll.view'));
create policy payroll_runs_insert on public.payroll_runs for insert to authenticated with check (public.has_permission('hr.payroll.create'));
create policy payroll_runs_update on public.payroll_runs for update to authenticated using (public.has_permission('hr.payroll.update')) with check (public.has_permission('hr.payroll.update'));
create policy payroll_runs_delete on public.payroll_runs for delete to authenticated using (public.has_permission('hr.payroll.delete'));
create trigger payroll_runs_soft_delete before update of deleted_at on public.payroll_runs for each row execute function public.enforce_soft_delete('hr.payroll');
create trigger payroll_runs_audit after insert or update or delete on public.payroll_runs for each row execute function public.audit_row();
alter table public.payslips enable row level security;
create policy payslips_select on public.payslips for select to authenticated using (public.has_permission('hr.payroll.view'));
create policy payslips_insert on public.payslips for insert to authenticated with check (public.has_permission('hr.payroll.create'));
create policy payslips_update on public.payslips for update to authenticated using (public.has_permission('hr.payroll.update')) with check (public.has_permission('hr.payroll.update'));
create policy payslips_delete on public.payslips for delete to authenticated using (public.has_permission('hr.payroll.delete'));
create trigger payslips_soft_delete before update of deleted_at on public.payslips for each row execute function public.enforce_soft_delete('hr.payroll');
create trigger payslips_audit after insert or update or delete on public.payslips for each row execute function public.audit_row();
alter table public.payslip_items enable row level security;
create policy payslip_items_select on public.payslip_items for select to authenticated using (public.has_permission('hr.payroll.view'));
create policy payslip_items_insert on public.payslip_items for insert to authenticated with check (public.has_permission('hr.payroll.create'));
create policy payslip_items_update on public.payslip_items for update to authenticated using (public.has_permission('hr.payroll.update')) with check (public.has_permission('hr.payroll.update'));
create policy payslip_items_delete on public.payslip_items for delete to authenticated using (public.has_permission('hr.payroll.delete'));
create trigger payslip_items_soft_delete before update of deleted_at on public.payslip_items for each row execute function public.enforce_soft_delete('hr.payroll');
create trigger payslip_items_audit after insert or update or delete on public.payslip_items for each row execute function public.audit_row();
alter table public.advances_loans enable row level security;
create policy advances_loans_select on public.advances_loans for select to authenticated using (public.has_permission('hr.payroll.view'));
create policy advances_loans_insert on public.advances_loans for insert to authenticated with check (public.has_permission('hr.payroll.create'));
create policy advances_loans_update on public.advances_loans for update to authenticated using (public.has_permission('hr.payroll.update')) with check (public.has_permission('hr.payroll.update'));
create policy advances_loans_delete on public.advances_loans for delete to authenticated using (public.has_permission('hr.payroll.delete'));
create trigger advances_loans_soft_delete before update of deleted_at on public.advances_loans for each row execute function public.enforce_soft_delete('hr.payroll');
create trigger advances_loans_audit after insert or update or delete on public.advances_loans for each row execute function public.audit_row();
alter table public.ppe_issues enable row level security;
create policy ppe_issues_select on public.ppe_issues for select to authenticated using (public.has_permission('hr.safety.view'));
create policy ppe_issues_insert on public.ppe_issues for insert to authenticated with check (public.has_permission('hr.safety.create'));
create policy ppe_issues_update on public.ppe_issues for update to authenticated using (public.has_permission('hr.safety.update')) with check (public.has_permission('hr.safety.update'));
create policy ppe_issues_delete on public.ppe_issues for delete to authenticated using (public.has_permission('hr.safety.delete'));
create trigger ppe_issues_soft_delete before update of deleted_at on public.ppe_issues for each row execute function public.enforce_soft_delete('hr.safety');
create trigger ppe_issues_audit after insert or update or delete on public.ppe_issues for each row execute function public.audit_row();
alter table public.trainings enable row level security;
create policy trainings_select on public.trainings for select to authenticated using (public.has_permission('hr.safety.view'));
create policy trainings_insert on public.trainings for insert to authenticated with check (public.has_permission('hr.safety.create'));
create policy trainings_update on public.trainings for update to authenticated using (public.has_permission('hr.safety.update')) with check (public.has_permission('hr.safety.update'));
create policy trainings_delete on public.trainings for delete to authenticated using (public.has_permission('hr.safety.delete'));
create trigger trainings_soft_delete before update of deleted_at on public.trainings for each row execute function public.enforce_soft_delete('hr.safety');
create trigger trainings_audit after insert or update or delete on public.trainings for each row execute function public.audit_row();
alter table public.medical_visits enable row level security;
create policy medical_visits_select on public.medical_visits for select to authenticated using (public.has_permission('hr.safety.view'));
create policy medical_visits_insert on public.medical_visits for insert to authenticated with check (public.has_permission('hr.safety.create'));
create policy medical_visits_update on public.medical_visits for update to authenticated using (public.has_permission('hr.safety.update')) with check (public.has_permission('hr.safety.update'));
create policy medical_visits_delete on public.medical_visits for delete to authenticated using (public.has_permission('hr.safety.delete'));
create trigger medical_visits_soft_delete before update of deleted_at on public.medical_visits for each row execute function public.enforce_soft_delete('hr.safety');
create trigger medical_visits_audit after insert or update or delete on public.medical_visits for each row execute function public.audit_row();
alter table public.incidents enable row level security;
create policy incidents_select on public.incidents for select to authenticated using (public.has_permission('hr.safety.view'));
create policy incidents_insert on public.incidents for insert to authenticated with check (public.has_permission('hr.safety.create'));
create policy incidents_update on public.incidents for update to authenticated using (public.has_permission('hr.safety.update')) with check (public.has_permission('hr.safety.update'));
create policy incidents_delete on public.incidents for delete to authenticated using (public.has_permission('hr.safety.delete'));
create trigger incidents_soft_delete before update of deleted_at on public.incidents for each row execute function public.enforce_soft_delete('hr.safety');
create trigger incidents_audit after insert or update or delete on public.incidents for each row execute function public.audit_row();
alter table public.evaluations enable row level security;
create policy evaluations_select on public.evaluations for select to authenticated using (public.has_permission('hr.employees.view'));
create policy evaluations_insert on public.evaluations for insert to authenticated with check (public.has_permission('hr.employees.create'));
create policy evaluations_update on public.evaluations for update to authenticated using (public.has_permission('hr.employees.update')) with check (public.has_permission('hr.employees.update'));
create policy evaluations_delete on public.evaluations for delete to authenticated using (public.has_permission('hr.employees.delete'));
create trigger evaluations_soft_delete before update of deleted_at on public.evaluations for each row execute function public.enforce_soft_delete('hr.employees');
create trigger evaluations_audit after insert or update or delete on public.evaluations for each row execute function public.audit_row();
alter table public.cash_accounts enable row level security;
create policy cash_accounts_select on public.cash_accounts for select to authenticated using (public.has_permission('finance.view'));
create policy cash_accounts_insert on public.cash_accounts for insert to authenticated with check (public.has_permission('finance.create'));
create policy cash_accounts_update on public.cash_accounts for update to authenticated using (public.has_permission('finance.update')) with check (public.has_permission('finance.update'));
create policy cash_accounts_delete on public.cash_accounts for delete to authenticated using (public.has_permission('finance.delete'));
create trigger cash_accounts_soft_delete before update of deleted_at on public.cash_accounts for each row execute function public.enforce_soft_delete('finance');
create trigger cash_accounts_audit after insert or update or delete on public.cash_accounts for each row execute function public.audit_row();
alter table public.transactions enable row level security;
create policy transactions_select on public.transactions for select to authenticated using (public.has_permission('finance.view'));
create policy transactions_insert on public.transactions for insert to authenticated with check (public.has_permission('finance.create'));
create policy transactions_update on public.transactions for update to authenticated using (public.has_permission('finance.update')) with check (public.has_permission('finance.update'));
create policy transactions_delete on public.transactions for delete to authenticated using (public.has_permission('finance.delete'));
create trigger transactions_soft_delete before update of deleted_at on public.transactions for each row execute function public.enforce_soft_delete('finance');
create trigger transactions_audit after insert or update or delete on public.transactions for each row execute function public.audit_row();
alter table public.expenses enable row level security;
create policy expenses_select on public.expenses for select to authenticated using (public.has_permission('finance.view'));
create policy expenses_insert on public.expenses for insert to authenticated with check (public.has_permission('finance.create'));
create policy expenses_update on public.expenses for update to authenticated using (public.has_permission('finance.update')) with check (public.has_permission('finance.update'));
create policy expenses_delete on public.expenses for delete to authenticated using (public.has_permission('finance.delete'));
create trigger expenses_soft_delete before update of deleted_at on public.expenses for each row execute function public.enforce_soft_delete('finance');
create trigger expenses_audit after insert or update or delete on public.expenses for each row execute function public.audit_row();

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
