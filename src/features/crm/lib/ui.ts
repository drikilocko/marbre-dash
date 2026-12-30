import type { BadgeTone } from '@/components/ui/badge';
import type { Lead } from '@/domain';

export function scoreTone(score: number): BadgeTone {
  if (score >= 70) return 'success';
  if (score >= 40) return 'warning';
  return 'neutral';
}

export const STAGE_TONES: Record<Lead['stage'], BadgeTone> = {
  nouveau: 'info',
  mesures: 'gold',
  devis_envoye: 'warning',
  negociation: 'warning',
  gagne: 'success',
  perdu: 'danger',
};
