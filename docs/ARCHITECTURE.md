# Artech Marbrerie — Architecture & guide des agents

> Document de référence pour les 4 agents qui codent les modules en parallèle (A1 à A4).
> Le **cœur partagé** (phase 0) est livré par l'agent fondation. Lisez ce document en entier avant d'écrire du code.

---

## 1. Démarrer

```bash
pnpm install
pnpm dev          # http://localhost:1420 (mode LOCAL, données de démo)
pnpm typecheck    # tsc --noEmit (TypeScript strict)
pnpm lint         # ESLint, 0 avertissement toléré
pnpm test         # Vitest
pnpm build        # typecheck + build Vite → dist/
pnpm format       # Prettier
pnpm db:sql       # régénère les migrations Supabase depuis src/domain
pnpm tauri:build  # installateur Windows NSIS (.exe), nécessite Rust
```

**Comptes de démonstration** (mode local), mot de passe `artech2026` :

| E-mail | Rôle |
|---|---|
| admin@artech.tg | Administrateur (tout) |
| comptable@artech.tg | Comptable |
| secretaire@artech.tg | Secrétaire |

La base locale (IndexedDB) se remplit automatiquement au premier lancement : 25 employés, 80 clients, 40 matières, 300 tranches, 120 projets sur 18 mois, environ 130 devis, 120 commandes, 210 factures, 210 paiements, des présences sur 60 jours, 3 paies, les dépenses et la trésorerie. *Paramètres → Recharger les données de démonstration* la réinitialise.

---

## 2. Arborescence

```
src/
  app/                  ← FONDATION : routeur, fournisseurs, garde-fous, registre des modules
    registry/           ← découverte automatique des manifestes (import.meta.glob)
    pages/              ← connexion, accès refusé, 404, écran de démarrage
  auth/                 ← FONDATION : RBAC (rbac.ts), AuthContext, usePermission, <Can>
  components/
    ui/                 ← FONDATION : primitives shadcn/ui (Button, Input, Dialog, Select…)
    layout/             ← FONDATION : AppShell, Sidebar, Topbar, KpiTicker, MobileTabBar, Ctrl+K
    shared/             ← FONDATION : PageHeader, DataTable, StatCard, FormWizard, états…
  data/                 ← FONDATION : Repository, adaptateurs local (Dexie) et Supabase, hooks, seed
  domain/               ← FONDATION : schémas Zod + types de TOUTES les entités (source unique)
  lib/                  ← FONDATION : format.ts, period.ts, export.ts, cn.ts
  stores/               ← FONDATION : état UI Zustand (thème, sidebar, période, mode expert)
  styles/               ← FONDATION : tokens.css (design system), globals.css
  features/<module>/    ← AGENTS : un dossier par module
    manifest.ts         ← menu + routes + actions Ctrl+K du module (OBLIGATOIRE)
    pages/              ← pages (export default), chargées à la demande
    components/         ← composants propres au module
    hooks/              ← hooks propres au module (requêtes composées, calculs)
    api/                ← logique métier / accès données du module (au-dessus des repositories)
    schemas/            ← schémas Zod de formulaires (dérivés de src/domain)
supabase/
  migrations/           ← SQL GÉNÉRÉ (ne pas éditer à la main)
  seed.sql              ← données de démo pour Supabase (dev)
scripts/generate-sql.ts ← générateur Zod → SQL
src-tauri/              ← shell Tauri 2 (identifiant com.artech.marbrerie, cible NSIS)
```

### Qui possède quoi

| Agent | Dossiers `src/features/` | Entités principales |
|---|---|---|
| **A1 · Commercial** | `dashboard`, `crm`, `sales` | clients, contacts, client_addresses, leads, activities, quotes, quote_lines, orders, invoices, invoice_lines, payments, credit_notes |
| **A2 · Stock & Production** | `stock`, `purchases`, `production` | materials, warehouses_locations, blocks, slabs, offcuts, consumables, stock_movements, suppliers, purchase_orders, po_lines, receptions, supplier_invoices, work_orders, operations, machines, maintenance, time_entries, non_conformities |
| **A3 · RH** | `hr` | departments, positions, employees, contracts, attendances, leaves, leave_balances, payroll_runs, payslips, payslip_items, advances_loans, ppe_issues, trainings, medical_visits, incidents, evaluations |
| **A4 · Chantiers, Finances & Mobile** | `projects`, `finance`, `reports` (+ build `.exe` / Android) | projects, project_tasks, installations, after_sales_tickets, cash_accounts, transactions, expenses, documents |
| Fondation | `system` | users, roles, permissions, settings, audit_logs, notifications |

Un agent peut **lire** toutes les entités (ex. A1 lit `slabs` pour le configurateur de devis), mais n'**écrit** dans les entités d'un autre agent que via les règles métier convenues (ex. « réserver une tranche » = `repo('slabs').update(id, { status: 'reservee', reserved_project_id })`).

---

## 3. Règles d'or

1. **Ne modifiez pas `src/components`, `src/domain`, `src/data`, `src/auth`, `src/app`, `src/lib`, `src/stores`, `src/styles` sans nécessité.** Besoin d'un champ, d'une table, d'un composant partagé ou d'une permission ? Demandez-le à l'agent fondation (ou, si vous êtes autorisé à le faire, faites un changement minimal, rétrocompatible, et signalez-le). Cela évite les conflits entre agents.
2. **Ne touchez jamais au dossier d'une autre feature**, et n'importez pas `@/features/<autre>` (ESLint l'interdit). Du code utile à plusieurs modules doit remonter dans le cœur partagé.
3. **Jamais d'accès direct à Dexie ou Supabase** depuis une feature (ESLint l'interdit) : passez par les repositories.
4. **Aucune couleur codée en dur** : uniquement les jetons Tailwind du design system (`bg-primary`, `text-muted-foreground`, `border-border`, `text-success`…).
5. **Aucun formatage manuel** de montants, dates ou surfaces : `formatMoney`, `formatDate`, `formatM2`… (`src/lib/format.ts`).
6. **Chaque écran gère ses 4 états** : chargement, vide (avec une action), erreur (avec « Réessayer »), succès (toast).
7. **Toute action destructive** passe par `useConfirm()` et reste annulable (suppression logique + `notify.undoable`).
8. **Aucune règle légale ou fiscale inventée** : lisez les paramètres (`settings` : `tax`, `payroll`, `hr.public_holidays`, `numbering`…).
9. Avant de rendre la main : `pnpm typecheck && pnpm lint && pnpm test && pnpm build` doivent passer.

---

## 4. Ajouter un module en 5 points

### ① Le dossier

```
src/features/<module>/{manifest.ts, pages/, components/, hooks/, api/, schemas/}
```

Les manifestes de **tous** les modules existent déjà : ils déclarent les entrées de menu, et chaque entrée sans page affiche « Module en construction ». Votre travail consiste à **ajouter vos routes** dans votre manifeste.

### ② Le manifeste (menu + routes) — aucun fichier partagé à modifier

Le registre (`src/app/registry`) découvre automatiquement `src/features/*/manifest.ts`. La sidebar, la barre d'onglets mobile, le fil d'Ariane, Ctrl+K et le routeur se construisent à partir de là.

```ts
// src/features/crm/manifest.ts
import { Plus, Target, Users } from 'lucide-react';
import type { ModuleManifest } from '@/app/registry';
import { useCount } from '@/data/hooks';

const manifest: ModuleManifest = {
  id: 'crm',
  title: 'Clients & CRM',
  owner: 'A1',
  nav: [
    {
      id: 'crm.clients',            // unique, préfixé par le module
      label: 'Clients',
      path: '/clients',             // les sous-routes /clients/... s'y rattachent
      icon: Users,
      section: 'commercial',        // overview | commercial | production | stock | hr | finance | analysis | system
      order: 10,
      permission: 'clients.view',   // masque l'entrée si le rôle ne l'a pas
      mobileTab: 2,                 // présent dans la barre d'onglets mobile (priorité)
      useBadge: () => useCount('leads', { where: { stage: 'nouveau' } }).data, // compteur optionnel
    },
  ],
  routes: [
    { path: '/clients', load: () => import('./pages/ClientsPage') },
    { path: '/clients/nouveau', load: () => import('./pages/ClientFormPage'), permission: 'clients.create', title: 'Nouveau client' },
    { path: '/clients/:id', load: () => import('./pages/ClientDetailPage'), title: 'Fiche client' },
  ],
  commands: [
    { id: 'crm.new-client', label: 'Nouveau client', icon: Plus, path: '/clients/nouveau', permission: 'clients.create' },
  ],
};
export default manifest;
```

- Les pages sont des `export default` chargées à la demande (code-splitting).
- La permission d'une route = `route.permission`, sinon celle de l'entrée de menu parente. Sans permission → écran « Accès refusé ».
- `title` alimente le fil d'Ariane (« Commercial › Clients › Fiche client »).

**Chemins conventionnels** (utilisés par Ctrl+K et les liens entre modules) :
`/clients/:id`, `/devis/:id`, `/devis/nouveau`, `/factures/:id`, `/projets/:id`, `/rh/employes/:id`, `/stock/tranches/:id`, `/stock/scanner`. Si vous créez ces écrans, utilisez exactement ces chemins.

### ③ Les données : repositories et hooks

```ts
import { useList, usePage, useCount, useEntity, useCreate, useUpdate, useRemove, useRestore, useDataSource } from '@/data';

const clients = useList('clients', { where: { status: 'actif' }, search: 'kodjo', orderBy: { field: 'name' }, limit: 50 });
const unpaid = useList('invoices', { where: { status: ['emise', 'en_retard'] }, ranges: [{ field: 'due_date', lt: todayIso() }] });
const client = useEntity('clients', id);
const create = useCreate('payments', ['invoices']); // 2e argument : autres entités à rafraîchir
await create.mutateAsync({ client_id, invoice_id, amount: 250000, method: 'mobile_money', paid_at: todayIso() });

// Logique métier multi-tables (dans features/<module>/api/) :
const ds = useDataSource();
await ds.repo('slabs').update(slabId, { status: 'reservee', reserved_project_id: projectId });
```

`ListQuery` : `where` (égalité ; tableau = IN ; `null` = IS NULL), `ranges` (`gte/lte/gt/lt`), `search` (champs `search` de l'entité, sans accents), `orderBy`, `limit`, `offset`, `includeDeleted`.

Conventions **identiques** en local et sur Supabase :
- champs en `snake_case` = colonnes SQL ;
- **montants en entiers FCFA** (jamais de décimales), **dimensions en mm**, surfaces en m² (`mmToM2`) ;
- dates métier `YYYY-MM-DD` (`todayIso()`), horodatages ISO ;
- `remove()` = suppression **logique** (`deleted_at`) ; `restore()` l'annule ;
- chaque écriture est **validée par Zod** (`RepositoryError` `validation`), unicité vérifiée (`conflict`), permissions vérifiées (`forbidden`, miroir de la RLS), et **tracée dans le journal d'audit**.

Types et schémas : `import { type Client, entities, CLIENT_TYPE_LABELS } from '@/domain'`.
- `entities.clients.schema` : ligne complète ; `entities.clients.input` : saisie (champs nullable optionnels, défauts appliqués).
- `InputOf<'clients'>` / `EntityOf<'clients'>` : types de création / de lecture.
- Formulaire : partez de `entities.clients.input` (`.pick()`, `.extend()`, `.refine()`) dans `features/<module>/schemas/`.

### ④ Les permissions

```tsx
import { usePermission, usePermissions, Can } from '@/auth';

const canCreate = usePermission('quotes.create');
const { can } = usePermissions();             // dans les boucles / colonnes
<Can I="costs.view"><MarginCell quote={q} /></Can>   // coûts et marges : TOUJOURS derrière costs.view
<Can any={['invoices.view', 'payments.view']}>…</Can>
```

Permissions = `ressource.action` ; actions : `view, create, update, delete, validate, export`. Ressources : voir `RESOURCE_LABELS` dans `src/auth/rbac.ts` (ex. `hr.payroll`, `hr.contracts` pour salaires/RIB, `costs` pour prix d'achat et marges). Joker : `quotes.*`, `hr.*`, `*`.

Rôles par défaut : **Administrateur** (`*`), **Comptable** (ventes, factures, paiements, achats, paie, finances, rapports, coûts), **Secrétaire** (clients, prospects, devis sans coûts, chantiers, SAV, documents, RH administrative sans salaires ni paie, stock en lecture). Le tableau de bord est visible par les trois : **filtrez chaque widget** avec `<Can>`.

### ⑤ Les composants partagés et le principe « téléphone »

```tsx
import { PageHeader, DataTable, StatCard, FormWizard, EmptyState, ErrorState, LoadingState, QueryState, useConfirm, notify } from '@/components/shared';
import { Button, ... } from '@/components/ui/button'; // + input, select, dialog, sheet, tabs, badge, card, form-field…
import { formatMoney, formatDate, formatM2, formatMl, formatDimensions, formatPercent, todayIso, mmToM2, computeVat } from '@/lib/format';
import { periodRange, variation, lastMonths } from '@/lib/period';
import { useUiStore } from '@/stores/ui'; // période globale : useUiStore((s) => s.period)
```

| Composant | Usage |
|---|---|
| `PageHeader` | titre + **une** action principale or (`primaryAction`), devient un bouton flottant sur téléphone |
| `DataTable` | TanStack : tri, recherche, colonnes masquables, pagination, **export Excel**, vue **cartes** sous 768 px (`meta.mobile: 'primary' \| 'secondary' \| 'trailing' \| 'hidden'`, `meta.align: 'right'` pour les montants, `meta.exportValue`) |
| `StatCard` | KPI + variation (`delta`, `higherIsBetter`) + sparkline (`trend`) |
| `FormWizard` | formulaire long en étapes avec barre de progression ; `validate: () => form.trigger([...])` |
| `QueryState` | gère chargement / erreur / vide d'une requête en une ligne |
| `useConfirm()` | `if (await confirm({ title, destructive: true })) …` |
| `notify` | `success`, `error(e)`, `info`, `undoable(message, onUndo)` |
| `FormField` (`ui/form-field`) | libellé + champ + aide + erreur accessibles (enfant direct : `Input`, `Textarea`, `SelectTrigger`) |
| `Input` | `icon={Search}`, `end={<span>m²</span>}` |

Principe n°1 (section 4 bis du cahier des charges) :
- **une action principale par écran** (`PageHeader.primaryAction`) ; 3 clics maximum ; formulaires longs en `FormWizard` ;
- cibles **≥ 44 px** : les composants `ui/` le garantissent, n'écrasez pas leurs hauteurs ;
- **pré-remplissage** (dernier client, matière la plus utilisée, prix catalogue, TVA des paramètres) ;
- champs avancés derrière « Plus d'options », affichés d'office si `useUiStore((s) => s.expertMode)` ;
- sous 768 px : la sidebar est remplacée par la **barre d'onglets** (entrées avec `mobileTab`, 4 maximum + « Plus »).

---

## 5. Design system

Jetons dans `src/styles/tokens.css` (thèmes `.dark` par défaut et `.light` travertin), exposés à Tailwind (`tailwind.config.ts`) :

| Jeton | Rôle |
|---|---|
| `background` / `surface` / `card` | anthracite `#0B0C0F` → `#14161B` (clair : travertin `#F6F3EE`) |
| `primary` / `primary-ink` | or / laiton `#C9A96E` (fond des boutons) / or lisible pour du texte |
| `foreground` / `carrare` | blanc Carrare `#EDEAE4` |
| `success` / `danger` / `warning` / `info` | `#3DDC97` / `#FF5C5C` / `#F5B544` / `#5B8DEF` |
| `chart-1` … `chart-6` | séries de graphiques Recharts : `stroke="hsl(var(--chart-1))"` |
| `rounded-card` (14 px) / `rounded-control` (10 px) | rayons |
| `.glass`, `.card-hover`, `.num` | carte translucide, halo or au survol, chiffres tabulaires |

Polices : Inter (UI) et Manrope (`font-display` : titres, grands chiffres), embarquées hors ligne. Veinage de marbre en arrière-plan (3 à 5 %). Transitions de 150 à 200 ms.

---

## 6. Couche de données

```
UI ─▶ hooks (@/data/hooks, TanStack Query) ─▶ DataSource.repo(entité) ─▶ LocalRepository (Dexie / IndexedDB)
                                                                     └─▶ SupabaseRepository (PostgREST + RLS)
```

- Sélection automatique (`src/data/config.ts`) : `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` présents → Supabase, sinon local. `VITE_DATA_MODE=local|supabase` force le mode. Voir `.env.example`.
- **Source unique de vérité : `src/domain`**. Le schéma Dexie, la validation et le SQL en dérivent. Après une modification du domaine (fondation uniquement) : `pnpm db:sql`, puis incrémentez `SEED_VERSION` (`src/data/seed/index.ts`) si le seed change.

### Mettre en place Supabase

1. Créer le projet, puis appliquer `supabase/migrations/*.sql` (`supabase db push`, ou les coller dans l'éditeur SQL dans l'ordre).
2. (Dev) charger `supabase/seed.sql` pour les données de démonstration.
3. Créer les comptes dans *Authentication* avec, dans les métadonnées, `{"role": "admin" | "comptable" | "secretaire", "full_name": "…"}` : le trigger `on_auth_user_created` crée le profil `public.users`.
4. Renseigner `.env` (copie de `.env.example`) et relancer `pnpm dev`.

RLS : chaque table est protégée par `public.has_permission('<ressource>.<action>')`, même logique que `src/auth/rbac.ts`. La suppression logique exige `.delete` (trigger), l'audit est écrit par trigger, un utilisateur ne peut pas changer son propre rôle.

---

## 7. Shell desktop et mobile (Tauri 2)

`src-tauri/` : identifiant `com.artech.marbrerie`, produit « Artech Marbrerie », cible **NSIS**, CSP stricte, capacités minimales (`core:default`, `opener:default`), icônes générées depuis `public/logo.svg` (`pnpm tauri icon public/logo.svg -o src-tauri/icons`). Dans Tauri, le routeur passe en mode hash. Le build `.exe` (`pnpm tauri:build`) nécessite **Rust** (rustup + MSVC Build Tools) et sera finalisé par A4, comme Android, l'updater et le plugin SQL hors ligne.

---

## 8. Tests

Vitest + jsdom + fake-indexeddb. Exemples à imiter :
- `src/lib/format.test.ts` : formatage FCFA, dates, m², TVA ;
- `src/auth/rbac.test.ts` : permissions des trois rôles ;
- `src/data/local/localRepository.test.ts` : CRUD, validation, unicité, suppression logique, audit, permissions, seed ;
- `src/app/registry/registry.test.ts` : registre des modules ;
- `src/app/App.test.tsx` : connexion de bout en bout, menus filtrés par rôle, route protégée.

Placez vos tests à côté du code : `src/features/<module>/**/*.test.ts(x)`. Pour tester une page, réutilisez `AppProviders` avec un `LocalDataSource` sur une base Dexie nommée au hasard (voir `App.test.tsx`).

---

## 9. Limitations connues de la phase 0

- `tauri build` n'a pas été lancé (Rust absent sur le poste) ; la structure est prête.
- Le mode local n'est pas synchronisé entre postes. La synchronisation PC ↔ téléphones passe par Supabase ; le cache hors ligne SQLite et la file de synchronisation sont à faire (A4).
- La RLS Supabase est au niveau des lignes : les colonnes de prix d'achat et de marge (`materials.purchase_price_m2`, `quotes.cost_total`…) sont masquées par l'UI (`costs.view`) mais restent lisibles par l'API pour un rôle qui voit la table. Les salaires et RIB sont isolés dans `contracts` (`hr.contracts`), donc invisibles pour la Secrétaire. Une vue SQL sans coûts sera ajoutée si nécessaire.
- La pagination de `DataTable` est côté client (adaptée jusqu'à environ 10 000 lignes) ; au-delà, utilisez `usePage` (pagination serveur) et la virtualisation (`@tanstack/react-virtual` est installé).
- i18n : français uniquement ; les libellés métier sont centralisés dans `src/domain` (`*_LABELS`).
- Les rôles personnalisés s'affichent dans la matrice mais ne s'éditent pas encore (écran Rôles en lecture seule).
- Les taux de paie (CNSS, IRPP) du seed sont des **valeurs de démonstration paramétrables** à faire valider par le comptable.
