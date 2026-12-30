import { z } from 'zod';
import { entities } from '@/domain';

/** Étape 1 : client et chantier (dérivé du schéma `quotes`). */
export const quoteClientStepSchema = entities.quotes.input
  .pick({ client_id: true, site_address: true })
  .extend({
    client_id: z.string({ required_error: 'Choisissez un client' }).uuid('Choisissez un client'),
  });

/** Étape 2 : une pièce. */
export const pieceSchema = z.object({
  material_id: z.string().uuid('Choisissez la matière'),
  length_mm: z.number().int().min(10, 'Longueur en mm requise').max(10000, 'Longueur > 10 m ?'),
  width_mm: z.number().int().min(10, 'Largeur en mm requise').max(5000, 'Largeur > 5 m ?'),
  quantity: z.number().int().min(1, 'Au moins 1'),
});

/** Erreurs par champ d'une pièce (pour l'affichage). */
export function pieceErrors(piece: unknown): Record<string, string> {
  const r = pieceSchema.safeParse(piece);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const i of r.error.issues) {
    const k = String(i.path[0]);
    out[k] ??= i.message;
  }
  return out;
}

/** Étape 3 : options. */
export const quoteOptionsSchema = z.object({
  waste_rate: z.number().min(0).max(60, 'Perte entre 0 et 60 %'),
  pose_price_m2: z.number().int().min(0),
  transport_price: z.number().int().min(0),
  discount: z.number().int().min(0, 'Remise positive'),
  validity_days: z.number().int().min(1).max(365),
});
