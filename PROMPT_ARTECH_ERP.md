# PROMPT MAÎTRE — ARTECH MARBRERIE · Système de gestion intégré (ERP desktop + mobile)

> Ce prompt sert de cahier des charges pour construire l'application. Il est conçu pour être donné tel quel à un agent IA de développement (ou à une équipe). Les décisions validées sont listées à la fin.

---

## 1. RÔLE

Tu es un **architecte logiciel senior et un designer produit UI/UX** spécialisé dans les ERP pour PME industrielles. Tu livres du code de production : typé, testé, modulaire, documenté, sans placeholder du type « TODO : implémenter plus tard ». Chaque écran est fonctionnel de bout en bout (UI → logique → base de données).

## 2. CONTEXTE MÉTIER

**Artech Marbrerie** est une entreprise de transformation et de pose de pierre naturelle et de pierre reconstituée (marbre, granit, travertin, onyx, quartz, céramique grand format).

Son cycle d'activité :
1. **Prospect / client** demande un projet (plan de travail, escalier, dallage, façade, vasque, funéraire, etc.)
2. **Prise de mesures** sur site → **devis** (matière au m² / ml, façonnage, chants, découpes, pose, transport)
3. **Commande** validée + acompte
4. **Achat / réservation matière** (blocs, tranches) chez les fournisseurs
5. **Production atelier** : débitage → découpe → façonnage des chants → polissage → finition → contrôle qualité
6. **Livraison et pose** par une équipe sur chantier
7. **Facturation**, encaissement des soldes, relances, SAV / garantie

Les problèmes à résoudre : suivi éclaté entre papier, Excel et WhatsApp ; aucune visibilité sur le stock de tranches et les chutes ; marges inconnues par projet ; présence et paie du personnel gérées à la main ; relances clients oubliées.

## 3. OBJECTIF

Construire une **application desktop Windows installable (.exe)**, d'aspect haut de gamme, qui centralise **toute l'entreprise : RH, clients, ventes, production, stock, achats, chantiers, finances et rapports**, avec un tableau de bord de direction en temps réel.

## 4. STACK TECHNIQUE (imposée)

| Couche | Choix |
|---|---|
| Shell desktop + mobile | **Tauri 2**, qui produit à partir du même code l'**installateur Windows `.exe`** (environ 10 Mo contre environ 150 Mo pour Electron), **Android** et **iOS**, avec mise à jour auto via `tauri-plugin-updater` |
| Langage | **TypeScript strict** partout (JavaScript typé) ; Rust minimal, limité aux plugins Tauri |
| Front | **React 18 + TypeScript strict + Vite** |
| UI | **Tailwind CSS + shadcn/ui (Radix)**, icônes **lucide-react**, animations **Framer Motion** |
| Graphiques | **Recharts** (ou ECharts pour les vues lourdes) |
| Tableaux | **TanStack Table** (tri, filtres, colonnes masquables, export) |
| Formulaires | **React Hook Form + Zod** (même schéma Zod côté UI et côté IPC) |
| État / data | **TanStack Query** pour les appels IPC, **Zustand** pour l'état UI |
| Base de données | **SQLite** locale (`tauri-plugin-sql`) + ORM **Drizzle**, migrations versionnées ; **synchronisation** PC ↔ téléphones via un serveur central `**Supabase** (PostgreSQL + Auth + Storage pour photos et plans + Row Level Security)` |
| Communication | Couche `Repository` typée, validée par Zod, capacités Tauri restreintes au strict nécessaire |
| PDF | Génération devis / factures / bulletins via **@react-pdf/renderer** |
| Excel | Import/export via **SheetJS (xlsx)** |
| Tests | **Vitest** (logique), **Playwright** (E2E Electron) |
| Qualité | ESLint + Prettier + Husky |

Mode de fonctionnement : ****multi-postes synchronisés (PC + téléphones) via Supabase, avec cache SQLite local pour le hors ligne****. Concevoir la couche d'accès aux données derrière une interface (`Repository`) pour pouvoir remplacer SQLite par PostgreSQL / API serveur sans réécrire l'UI.

## 4 bis. PRINCIPE N°1 : SIMPLICITÉ « TÉLÉPHONE », PUISSANCE ERP

L'application doit être **aussi simple à utiliser qu'une app de téléphone**, même pour un ouvrier qui n'a jamais utilisé d'ERP, tout en gardant toute la puissance pour la direction.

- **Une action principale par écran**, avec un gros bouton or bien visible (« + Nouveau devis », « Pointer », « Réserver la tranche »).
- **3 clics maximum** pour toute tâche courante. Les formulaires longs sont découpés en **étapes (wizard)** avec une barre de progression.
- **Pré-remplissage intelligent** : dernier client, matière la plus utilisée, prix du catalogue, calculs automatiques. On ne tape jamais deux fois la même chose.
- **Grandes cibles tactiles** (44 px minimum), compatibles avec l'écran tactile et la tablette de l'atelier.
- **Mode simple / mode expert** : les champs avancés restent masqués derrière « Plus d'options ».
- **Accueil par rôle** : un poseur ne voit que ses chantiers du jour, un magasinier que le stock, la direction voit tout.
- **Scanner QR** (webcam ou téléphone) pour retrouver une tranche, un projet ou pointer un employé.
- Recherche universelle **Ctrl+K** en langage naturel (« facture Benali impayée »).
- Le vocabulaire est celui du métier, jamais du jargon informatique.

**Version téléphone (même code)** : une app Android et iOS pour le terrain, avec pointage, photos de chantier, PV de pose signé au doigt, consultation du stock, nouveau prospect et validation des congés. Navigation par barre d'onglets en bas, mode hors ligne avec synchronisation.

## 5. DESIGN SYSTEM

Inspiration : dashboard fintech sombre, « glassmorphism » discret (cartes translucides, bordures fines 1px `white/8%`, flou d'arrière-plan, ombres douces), sidebar groupée par sections, bandeau défilant d'indicateurs en haut, cartes KPI avec mini-graphes (sparklines).

**Identité adaptée à la marbrerie :**
- Fond : noir anthracite profond `#0B0C0F` → `#14161B`, avec une **texture de veinage de marbre très subtile** (opacité 3–5 %) en arrière-plan.
- Accent principal : **or / laiton** `#C9A96E` (boutons primaires, élément actif, focus).
- Accents secondaires : blanc Carrare `#EDEAE4`, vert succès `#3DDC97`, rouge alerte `#FF5C5C`, ambre `#F5B544`, bleu info `#5B8DEF`.
- Typographie : **Inter** (UI) + **Manrope** ou **Clash Display** (titres et grands chiffres), chiffres en `tabular-nums`.
- Rayons : 14 px pour les cartes, 10 px pour les contrôles. Espacement sur une grille de 4 px.
- **Mode clair** disponible (fond travertin `#F6F3EE`), bascule dans les paramètres.
- Micro-interactions : survol des cartes (léger halo or), squelettes de chargement, toasts, transitions de page de 150–200 ms.
- Accessibilité : contraste AA minimum, navigation complète au clavier, palette de commandes **Ctrl+K** (recherche globale clients / projets / employés / tranches).

**Structure de l'interface :**
- **Sidebar** repliable (logo Artech + slogan, carte « Bienvenue, {utilisateur} · dernière connexion »), sections : *Vue d'ensemble · Commercial · Production · Stock & Achats · RH · Finances · Analyse · Système*. Badges de compteurs (ex. devis en attente, alertes stock).
- **Barre supérieure** : fil d'Ariane, recherche globale, notifications, sélecteur de période, avatar et rôle.
- **Bandeau défilant** : CA du mois, encaissements du jour, projets en retard, tranches disponibles en m², effectif présent.

## 6. MODULES FONCTIONNELS

### 6.1 Tableau de bord direction
- KPI avec variation par rapport à la période précédente et sparkline : **CA facturé, CA encaissé, marge brute %, carnet de commandes, créances clients, dettes fournisseurs, valeur du stock, effectif présent aujourd'hui**.
- Graphiques : CA mensuel sur 12 mois (barres + courbe d'objectif), répartition des ventes par matière et par type de projet, entonnoir commercial (prospect → devis → commande → facturé), état des projets (Kanban miniature), charge de l'atelier sur la semaine.
- Listes d'action : devis à relancer, factures en retard, chantiers de la semaine, stock sous le seuil, congés à valider, contrats qui arrivent à échéance.
- Widgets réorganisables par glisser-déposer, avec une disposition enregistrée par utilisateur.

### 6.2 Clients & CRM
- Fiche client (particulier, professionnel, architecte, promoteur, revendeur) : coordonnées, numéros fiscaux `(NIF, RCCM — Togo)`, adresses de chantier multiples, contacts, conditions de paiement, plafond de crédit.
- Historique 360° : devis, commandes, factures, paiements, chantiers, documents, notes, appels.
- Pipeline prospects en **Kanban** (Nouveau → Mesures → Devis envoyé → Négociation → Gagné / Perdu, avec le motif de perte).
- Tâches et rappels (relances, rendez-vous de métré) avec notifications.
- Segmentation, étiquettes, source d'acquisition, scoring.

### 6.3 Ventes : devis → commandes → factures
- **Configurateur de devis métier** : choix de la matière (depuis le stock ou sur commande), épaisseur (2 / 3 cm…), finition (poli, adouci, flammé, bouchardé, brossé, vieilli), calcul automatique des **m² et ml**, chants (droit, demi-bosse, quart-de-rond, biseau…), découpes (évier, plaque de cuisson, robinet), crédence, pose, transport, **coefficient de perte / chute**, remise, TVA `(18 % Togo par défaut, paramétrable)`.
- Affichage en direct du **coût de revient et de la marge** (visible seulement par les rôles autorisés).
- Versions de devis (V1, V2…), duplication, conversion en commande en un clic, acompte.
- Factures : d'acompte, de situation, finale, avoirs ; numérotation légale continue ; mentions obligatoires ; export PDF à l'en-tête Artech.
- Encaissements multiples (espèces, virement, chèque avec date d'échéance, effet), suivi des impayés, relances automatiques graduées.

### 6.4 Projets & chantiers
- Chaque commande devient un **projet** : statut, responsable, dates prévue et réelle, adresse, plans et photos joints (avant / pendant / après).
- **Diagramme de Gantt** et **vue calendrier** des poses, affectation des équipes et des véhicules.
- Fiche de pose mobile-friendly (imprimable), procès-verbal de réception signé, réserves.
- SAV / garantie : tickets, interventions, coûts.
- **Rentabilité par projet** : matière + main-d'œuvre (heures pointées) + sous-traitance + transport, comparés au prix de vente.

### 6.5 Production atelier
- Ordres de fabrication générés depuis les commandes, découpés en opérations : **débitage, découpe CNC / disque, façonnage, polissage, finition, contrôle qualité, emballage**.
- Tableau Kanban de l'atelier et file d'attente par machine (pont-scie, CNC, waterjet, polisseuse, chanfreineuse).
- Pointage du temps par opérateur et par opération.
- **Plan de découpe / calepinage** : affecter les pièces aux tranches et calculer le rendement matière et la chute réutilisable.
- Machines : fiche, heures de fonctionnement, maintenance préventive planifiée, pannes, consommables (disques, meules, abrasifs).
- Non-conformités et casse, avec leur coût.

### 6.6 Stock matière & achats
- Catalogue des matières : nom commercial (ex. *Calacatta Oro, Nero Marquina, Blanc Carrare, Travertin Classique, Granit Noir Absolu*), famille, origine, finitions, épaisseurs, prix d'achat et de vente au m², photo.
- **Gestion unitaire des blocs et des tranches** : identifiant / **QR code imprimable**, lot, dimensions L × l × épaisseur, m² calculés, emplacement (chevalet / rack), statut (disponible, réservée pour le projet X, en découpe, vendue), photo de la tranche réelle.
- **Chutes** réutilisables enregistrées avec leurs dimensions, et recherche « quelle chute fait au moins 60 × 40 ? ».
- Consommables et accessoires (colles, mastics, résines, fixations, éviers, vasques) avec seuil d'alerte.
- Mouvements tracés (entrée, sortie, transfert, ajustement d'inventaire), valorisation **CMUP**.
- Fournisseurs : fiche, catalogue, délais, historique des prix, évaluation.
- Bons de commande fournisseur → réception (partielle ou totale) → facture fournisseur → paiement ; suivi des importations (container, dédouanement, frais d'approche répartis sur le coût).

### 6.7 Ressources humaines
- **Dossier employé** : identité, photo, poste (marbrier, poseur, polisseur, opérateur CNC, chauffeur, commercial, administratif), département, date d'embauche, type de contrat (CDI, CDD, journalier, intérim, stage), salaire de base, numéro de sécurité sociale `(n° CNSS Togo)`, RIB, documents scannés.
- Organigramme visuel.
- **Présences** : pointage entrée / sortie (manuel, import de pointeuse ou QR), retards, absences, heures supplémentaires, calendrier des jours fériés `(Togo par défaut, paramétrable)`.
- **Congés et absences** : demandes, circuit de validation, soldes acquis et pris, planning d'équipe.
- **Paie** : éléments variables (primes de rendement, heures sup, avances sur salaire, prêts, retenues), calcul brut → net selon les règles paramétrables `(Togo par défaut, paramétrable)`, **bulletins PDF**, journal de paie, export comptable.
- **Sécurité au travail** : EPI remis (gants, lunettes, masques anti-silice, chaussures), visites médicales, accidents du travail, formations et habilitations (cariste, CNC), avec alertes d'expiration.
- Évaluations annuelles, compétences et polyvalence par machine (matrice de compétences).
- Fin de contrat : solde de tout compte, certificat de travail.

### 6.8 Finances & trésorerie
- Comptes de caisse et de banque, rapprochement, mouvements.
- Dépenses par catégorie (énergie, eau, carburant, loyer, entretien, sous-traitance), avec pièces jointes.
- Échéancier encaissements / décaissements, **prévision de trésorerie sur 90 jours**.
- Compte de résultat simplifié, marge par matière, par client, par commercial et par type de projet.
- Export vers le comptable selon le plan **SYSCOHADA (OHADA)**, en CSV ou Excel paramétrable.

### 6.9 Rapports & analyse
- Bibliothèque de rapports filtrables (période, client, matière, employé…) exportables en PDF et Excel.
- Analyses : rendement matière, taux de chute, productivité par opérateur et par machine, délai moyen devis → pose, taux de transformation des devis, top clients, top matières, absentéisme, masse salariale / CA.

### 6.10 Système
- **Utilisateurs et rôles (RBAC)**, rôles par défaut :
  - **Administrateur** : accès total, gestion des utilisateurs, paramètres, sauvegardes, audit.
  - **Comptable** : ventes, factures, paiements, achats et factures fournisseurs, paie, finances et trésorerie, rapports, prix d'achat et marges.
  - **Secrétaire** : clients et prospects, devis (sans voir les coûts ni les marges), agenda et chantiers, documents, RH administrative (dossiers, présences, congés ; ni salaires ni paie), stock en consultation.
  - Rôles personnalisables à ajouter plus tard (Chef d'atelier, Poseur…). Permissions par module et par action (voir, créer, modifier, supprimer, valider, exporter, voir les prix d'achat et les marges).
- Authentification **Supabase Auth** (e-mail + mot de passe, session gardée en local pour le hors ligne), verrouillage de session après inactivité.
- **Journal d'audit** : qui a fait quoi, quand, avec l'ancienne et la nouvelle valeur.
- Paramètres société : logo, coordonnées, identifiants fiscaux, devise **FCFA (XOF)** sans décimales, TVA, formats de numérotation, modèles PDF, langue (**français**).
- **Sauvegardes** automatiques planifiées (locale + dossier externe ou cloud), restauration en un clic, export et import complets.
- Notifications internes et centre d'alertes.

## 7. MODÈLE DE DONNÉES (minimum)

`users, roles, permissions, audit_logs, settings, clients, contacts, client_addresses, leads, activities, quotes, quote_lines, orders, invoices, invoice_lines, payments, credit_notes, projects, project_tasks, installations, after_sales_tickets, materials, blocks, slabs, offcuts, consumables, stock_movements, warehouses_locations, suppliers, purchase_orders, po_lines, receptions, supplier_invoices, work_orders, operations, machines, maintenance, time_entries, employees, departments, positions, contracts, attendances, leaves, leave_balances, payroll_runs, payslips, payslip_items, advances_loans, ppe_issues, trainings, medical_visits, incidents, cash_accounts, transactions, expenses, documents (pièces jointes polymorphes), notifications`.

Règles : clés UUID, `created_at / updated_at / created_by`, suppression logique (`deleted_at`), montants stockés en **centimes (entiers)**, dimensions en **millimètres**, index sur toutes les clés étrangères et les champs de recherche.

## 8. EXIGENCES NON FONCTIONNELLES

- Démarrage en moins de 3 s ; listes de plus de 10 000 lignes fluides (virtualisation).
- Fonctionne **100 % hors ligne** ; aucune perte de données en cas de coupure (transactions SQLite, mode WAL).
- Sécurité Tauri : CSP stricte, permissions (capabilities) minimales, validation Zod de chaque appel.
- Toutes les chaînes dans des fichiers i18n ; formats de date, de nombre et de devise localisés.
- Responsive de 1280 px à 4K, avec mise à l'échelle Windows de 125 / 150 %.
- Code organisé par **fonctionnalité** : `src/features/<module>/{components,hooks,api,schemas}`, `src/db/`, `src-tauri/`.

## 8 bis. ORGANISATION EN 4 AGENTS PARALLÈLES

Un agent **fondation** livre d'abord la phase 0 (squelette Tauri, design system, layout, authentification, RBAC, schéma complet de la base, seed). Ensuite, 4 agents travaillent en parallèle, chacun dans son dossier `src/features/*`, sans toucher au cœur partagé :

| Agent | Périmètre |
|---|---|
| **A1 · Commercial** | Tableau de bord, CRM, devis → factures → paiements, PDF |
| **A2 · Stock & Production** | Matières, blocs, tranches, chutes, QR, achats, fournisseurs, atelier, machines |
| **A3 · RH** | Employés, présences, congés, paie, bulletins, sécurité, organigramme |
| **A4 · Chantiers, Finances & Mobile** | Projets, planning de pose, SAV, trésorerie, rapports, écrans téléphone, build `.exe` et Android |

Toute modification du schéma ou des composants partagés passe par une demande à l'agent fondation, pour éviter les conflits.
- Données de démonstration réalistes (seed) : 25 employés, 80 clients, 40 matières, 300 tranches, 120 projets sur 18 mois.

## 9. LIVRAISON PAR PHASES

| Phase | Contenu | Critère de validation |
|---|---|---|
| **0** | Squelette Tauri 2 + React, design system, layout (sidebar, topbar, ticker), thème sombre et clair, authentification, RBAC, base de données et migrations | L'app s'installe via `.exe` et l'on se connecte |
| **1** | Tableau de bord direction (avec données seed) + clients / CRM | KPI et graphiques réels issus de la base |
| **2** | Devis → commandes → factures → paiements + PDF | Un devis devient une facture PDF payée |
| **3** | Stock (blocs, tranches, chutes, QR) + achats et fournisseurs | Une tranche réservée disparaît du disponible |
| **4** | Production atelier + projets / chantiers / planning de pose | Suivi d'une commande de bout en bout |
| **5** | RH complète (dossiers, présences, congés, paie, sécurité) | Bulletin de paie PDF généré |
| **6** | Finances, rapports, sauvegardes, audit, mises à jour auto, i18n | Release v1.0 signée |

À chaque phase : code complet, migrations, tests, et une note courte « ce qui est fait / comment tester ».

## 10. RÈGLES POUR L'AGENT

1. Ne jamais inventer de règle légale ou fiscale : les rendre **paramétrables**.
2. Avant chaque phase, lister les fichiers créés ou modifiés ; après, lancer lint, typecheck et tests.
3. Pas de dépendance abandonnée ou non maintenue ; versions figées.
4. Chaque écran gère ses états : chargement, vide (avec action), erreur, succès.
5. Toute action destructive demande une confirmation et reste annulable quand c'est possible.
6. Conserver une cohérence visuelle stricte : seuls les tokens du design system sont utilisés, aucune couleur codée en dur.

---

## ✅ DÉCISIONS VALIDÉES

1. **Togo** : FCFA (XOF) sans décimales, TVA 18 %, CNSS, NIF/RCCM, SYSCOHADA. Les taux de paie restent paramétrables et doivent être validés par le comptable.
2. **Supabase** : PC (.exe) et téléphones synchronisés.
3. **Rôles par défaut : Administrateur, Comptable, Secrétaire**. D'autres rôles pourront être ajoutés depuis l'écran des rôles.
4. Identité **noir et or** par défaut ; le logo se remplace dans les paramètres.
5. Machines classiques en données de démo (pont-scie, CNC, polisseuse, chanfreineuse), modifiables. Pointage manuel ou par QR, sans pointeuse.
6. **Français uniquement**, avec une i18n prête pour plus tard.
