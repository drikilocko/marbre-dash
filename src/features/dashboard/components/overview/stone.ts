/**
 * Teinte de la pastille d'une matière, déduite de sa couleur décrite en texte
 * (« Blanc veiné or », « Noir pailleté »…). Retourne un fond CSS et la couleur du texte.
 */
const BASES: [RegExp, string][] = [
  [/noir/, '#1b1c20'],
  [/bleu/, '#5b7fa6'],
  [/vert/, '#3f7a5c'],
  [/rouge/, '#9c3b32'],
  [/rose/, '#d9a3a0'],
  [/miel|ocre|jaune/, '#d6a756'],
  [/noisette/, '#a0764d'],
  [/brun|marron/, '#7a5636'],
  [/beige|cr[eè]me/, '#d8c3a0'],
  [/gris/, '#8d9096'],
  [/blanc/, '#ece8e1'],
];

const VEINS: [RegExp, string][] = [
  [/veiné or|or$/, '#c9a24a'],
  [/veiné noir/, '#2a2a2e'],
  [/veiné blanc/, '#e9e9e9'],
  [/veiné gris|veiné/, '#9a9ca3'],
];

const FAMILY_FALLBACK: Record<string, string> = {
  marbre: '#e6e1d8',
  granit: '#6f6f74',
  travertin: '#d2b98f',
  onyx: '#d9b86c',
  quartz: '#c9ccd1',
  ceramique: '#b8b2aa',
  pierre_locale: '#9a7b58',
};

export interface Swatch {
  background: string;
  color: string;
}

function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

export function stoneSwatch(colorText: string | null | undefined, family: string): Swatch {
  const text = (colorText ?? '').toLowerCase();
  const base = BASES.find(([re]) => re.test(text))?.[1] ?? FAMILY_FALLBACK[family] ?? '#8d9096';
  const vein = VEINS.find(([re]) => re.test(text))?.[1];
  const speckled = /moucheté|pailleté/.test(text);
  let background = `radial-gradient(circle at 30% 25%, rgba(255,255,255,.35), transparent 55%), ${base}`;
  if (vein) {
    background = `linear-gradient(135deg, transparent 38%, ${vein} 45%, transparent 52%, transparent 66%, ${vein}aa 70%, transparent 74%), ${background}`;
  } else if (speckled) {
    const dot = isLight(base) ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.55)';
    background = `radial-gradient(${dot} 1px, transparent 1.5px) 0 0 / 5px 5px, ${background}`;
  }
  return { background, color: isLight(base) ? '#1b1c20' : '#f5f5f5' };
}
