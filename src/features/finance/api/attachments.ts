import type { DataSource } from '@/data';

/**
 * Pièces jointes des dépenses (table polymorphe `documents`, entity = 'expenses').
 * Les photos de justificatifs sont réduites (1600 px, JPEG) puis stockées en data URL :
 * fonctionne hors ligne ; l'envoi vers Supabase Storage relève du cœur partagé.
 */
const MAX_SIDE = 1600;
const MAX_BYTES = 4 * 1024 * 1024;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Lecture du fichier impossible.'));
    r.readAsDataURL(file);
  });
}

async function shrinkImage(dataUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Image illisible.'));
    i.src = dataUrl;
  });
  const ratio = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * ratio);
  canvas.height = Math.round(img.height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.75);
}

export async function attachToExpense(ds: DataSource, expenseId: string, file: File) {
  let dataUrl = await readAsDataUrl(file);
  let mime = file.type || 'application/octet-stream';
  let name = file.name;
  if (mime.startsWith('image/') && mime !== 'image/svg+xml') {
    try {
      dataUrl = await shrinkImage(dataUrl);
      mime = 'image/jpeg';
      name = name.replace(/\.\w+$/, '') + '.jpg';
    } catch {
      /* image conservée telle quelle */
    }
  } else if (file.size > MAX_BYTES) {
    throw new Error('Justificatif trop volumineux (4 Mo maximum).');
  }
  return ds.repo('documents').create({
    entity: 'expenses',
    entity_id: expenseId,
    name,
    mime_type: mime,
    size_bytes: Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75),
    storage_path: dataUrl,
    category: 'facture',
    phase: null,
  });
}
