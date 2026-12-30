import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

/** Sections de la sidebar, dans l'ordre d'affichage. */
export const SECTIONS = [
  { id: 'overview', label: "Vue d'ensemble" },
  { id: 'commercial', label: 'Commercial' },
  { id: 'production', label: 'Production' },
  { id: 'stock', label: 'Stock & Achats' },
  { id: 'hr', label: 'RH' },
  { id: 'finance', label: 'Finances' },
  { id: 'analysis', label: 'Analyse' },
  { id: 'system', label: 'Système' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

export type AgentOwner = 'foundation' | 'A1' | 'A2' | 'A3' | 'A4' | 'V1' | 'V2' | 'V3';

/** Entrée de menu (sidebar, barre d'onglets mobile, palette Ctrl+K, fil d'Ariane). */
export interface NavItem {
  /** Identifiant unique, préfixé par le module : « crm.clients ». */
  id: string;
  label: string;
  /** Chemin racine de l'entrée, ex. « /clients ». Les sous-routes (« /clients/:id ») lui sont rattachées. */
  path: string;
  icon: LucideIcon;
  section: SectionId;
  /** Ordre dans la section (petit = en haut). */
  order: number;
  /** Permission requise pour VOIR l'entrée (toutes si tableau). */
  permission?: string | readonly string[];
  /** Présent dans la barre d'onglets mobile ; valeur = priorité (1 = premier). */
  mobileTab?: number;
  /** Libellé court pour la barre d'onglets mobile. */
  shortLabel?: string;
  /** Mots-clés supplémentaires pour Ctrl+K. */
  keywords?: string[];
  /** Hook React renvoyant un compteur (badge) ; appelé dans son propre composant. */
  useBadge?: () => number | null | undefined;
  /** Description affichée sur la page « Module en construction ». */
  description?: string;
  /** Fonctionnalités prévues (page « en construction »). */
  planned?: string[];
}

export interface ModuleRoute {
  /** Chemin absolu : « /clients », « /clients/:id », « /devis/nouveau »… */
  path: string;
  /** Chargement paresseux de la page (code-splitting). */
  load: () => Promise<{ default: ComponentType }>;
  /** Permission requise pour ouvrir la page (sinon écran « Accès refusé »). */
  permission?: string | readonly string[];
  /** Titre pour le fil d'Ariane (sinon celui de l'entrée de menu parente). */
  title?: string;
}

/** Action rapide de la palette Ctrl+K (« Nouveau devis », « Pointer »…). */
export interface CommandAction {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  permission?: string | readonly string[];
  keywords?: string[];
}

/** Manifeste exporté par chaque feature : `src/features/<module>/manifest.ts`. */
export interface ModuleManifest {
  id: string;
  title: string;
  owner: AgentOwner;
  nav: NavItem[];
  routes: ModuleRoute[];
  commands?: CommandAction[];
}
