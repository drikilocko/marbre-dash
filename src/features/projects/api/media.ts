/**
 * Préparation des photos de chantier avant enregistrement.
 *
 * Les photos sont réduites (1600 px max, JPEG 0,75) puis stockées en data URL dans
 * `documents.storage_path`, ce qui fonctionne hors ligne et en mode local. Avec Supabase,
 * le cœur partagé devra fournir un envoi vers Supabase Storage (voir le rapport A4).
 */
export const MAX_PHOTO_SIDE = 1600;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible.'));
    img.src = src;
  });
}

export interface PreparedFile {
  name: string;
  mime_type: string;
  size_bytes: number;
  dataUrl: string;
}

/** Réduit une image ; renvoie le fichier tel quel (data URL) si ce n'est pas une image. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const original = await readAsDataUrl(file);
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    if (file.size > MAX_FILE_BYTES)
      throw new Error('Fichier trop volumineux (4 Mo maximum hors photos).');
    return { name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, dataUrl: original };
  }
  try {
    const img = await loadImage(original);
    const ratio = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
    const size = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
    return {
      name: file.name.replace(/\.\w+$/, '') + '.jpg',
      mime_type: 'image/jpeg',
      size_bytes: size,
      dataUrl,
    };
  } catch {
    return { name: file.name, mime_type: file.type, size_bytes: file.size, dataUrl: original };
  }
}
