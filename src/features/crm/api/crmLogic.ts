/** Logique pure du CRM (testée dans crmLogic.test.ts). */
import { LEAD_STAGES, type Lead } from '@/domain';

export type LeadStage = (typeof LEAD_STAGES)[number];

/** Probabilité par défaut de chaque étape du pipeline (pré-remplissage, modifiable). */
export const STAGE_PROBABILITY: Record<LeadStage, number> = {
  nouveau: 10,
  mesures: 25,
  devis_envoye: 45,
  negociation: 65,
  gagne: 100,
  perdu: 0,
};

export const LOST_REASONS = [
  'Prix trop élevé',
  'Délai trop long',
  'Choix d’un concurrent',
  'Projet reporté',
  'Pas de réponse du client',
  'Matière indisponible',
] as const;

/** Prochain code client « CLI-0081 » (codes supprimés inclus : pas de réutilisation). */
export function nextClientCode(codes: readonly string[]): string {
  let max = 0;
  for (const c of codes) {
    const m = /^CLI-(\d+)$/.exec(c);
    if (m?.[1]) max = Math.max(max, Number(m[1]));
  }
  return `CLI-${String(max + 1).padStart(4, '0')}`;
}

/** Regroupe les prospects par étape, dans l'ordre du pipeline. */
export function groupByStage(leads: readonly Lead[]): Record<LeadStage, Lead[]> {
  const out = Object.fromEntries(LEAD_STAGES.map((s) => [s, [] as Lead[]])) as Record<
    LeadStage,
    Lead[]
  >;
  for (const l of leads) out[l.stage].push(l);
  return out;
}

/** Valeur du pipeline : brute et pondérée par la probabilité (étapes ouvertes seulement). */
export function pipelineValue(
  leads: readonly Pick<Lead, 'stage' | 'estimated_amount' | 'probability'>[],
) {
  let gross = 0;
  let weighted = 0;
  for (const l of leads) {
    if (l.stage === 'gagne' || l.stage === 'perdu') continue;
    gross += l.estimated_amount;
    weighted += Math.round((l.estimated_amount * l.probability) / 100);
  }
  return { gross, weighted };
}

/** Taux de transformation : gagnés / (gagnés + perdus), en %. */
export function winRate(leads: readonly Pick<Lead, 'stage'>[]): number | null {
  const won = leads.filter((l) => l.stage === 'gagne').length;
  const lost = leads.filter((l) => l.stage === 'perdu').length;
  return won + lost > 0 ? (won / (won + lost)) * 100 : null;
}

/**
 * Patch à appliquer quand un prospect change d'étape.
 * « Perdu » exige un motif ; quitter « Perdu » efface le motif.
 */
export function stageChangePatch(
  lead: Pick<Lead, 'stage' | 'probability'>,
  to: LeadStage,
  lostReason?: string | null,
): Partial<Pick<Lead, 'stage' | 'probability' | 'lost_reason'>> {
  if (to === 'perdu' && !lostReason?.trim()) throw new Error('Indiquez le motif de perte.');
  const patch: Partial<Pick<Lead, 'stage' | 'probability' | 'lost_reason'>> = {
    stage: to,
    probability: STAGE_PROBABILITY[to],
  };
  if (to === 'perdu') patch.lost_reason = lostReason!.trim();
  else if (lead.stage === 'perdu') patch.lost_reason = null;
  return patch;
}

export interface ScoreInputs {
  /** CA TTC encaissé sur 24 mois. */
  paidRevenue: number;
  /** Nombre de factures payées en retard ou encore en retard. */
  lateInvoices: number;
  totalInvoices: number;
  quotes: number;
  acceptedQuotes: number;
  /** Jours depuis la dernière interaction (devis, facture, activité). null = jamais. */
  daysSinceLastContact: number | null;
}

/**
 * Score client 0–100 (indicatif, pour prioriser les relances commerciales) :
 * - valeur : jusqu'à 40 pts (paliers de CA) ;
 * - fiabilité de paiement : jusqu'à 25 pts ;
 * - transformation des devis : jusqu'à 20 pts ;
 * - récence : jusqu'à 15 pts.
 */
export function computeClientScore(i: ScoreInputs): number {
  const value =
    i.paidRevenue >= 20_000_000
      ? 40
      : i.paidRevenue >= 10_000_000
        ? 32
        : i.paidRevenue >= 5_000_000
          ? 24
          : i.paidRevenue >= 1_000_000
            ? 16
            : i.paidRevenue > 0
              ? 8
              : 0;
  const reliability =
    i.totalInvoices === 0
      ? 12
      : Math.round(25 * (1 - Math.min(1, i.lateInvoices / i.totalInvoices)));
  const conversion = i.quotes === 0 ? 8 : Math.round((20 * i.acceptedQuotes) / i.quotes);
  const recency =
    i.daysSinceLastContact === null
      ? 0
      : i.daysSinceLastContact <= 30
        ? 15
        : i.daysSinceLastContact <= 90
          ? 10
          : i.daysSinceLastContact <= 365
            ? 5
            : 0;
  return Math.max(0, Math.min(100, value + reliability + conversion + recency));
}

/** Normalise une étiquette : minuscules sauf sigles, espaces simples. */
export function normalizeTag(tag: string): string {
  const t = tag.trim().replace(/\s+/g, ' ');
  if (!t) return '';
  return t === t.toUpperCase() && t.length <= 4 ? t : t.toLowerCase();
}
