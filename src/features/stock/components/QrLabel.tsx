import { Printer } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/shared';
import { cn } from '@/lib/cn';
import { encodeQr, qrSvgPath } from '../api/qr';

/** QR code SVG (modules foncés sur fond Carrare, lisible dans les deux thèmes). */
export function QrCode({
  value,
  className,
  title,
}: {
  value: string;
  className?: string;
  title?: string;
}) {
  const { path, dim } = useMemo(() => {
    const qr = encodeQr(value);
    return { path: qrSvgPath(qr, 4), dim: qr.size + 8 };
  }, [value]);
  return (
    <svg
      viewBox={`0 0 ${dim} ${dim}`}
      className={cn('rounded-control bg-carrare text-primary-foreground', className)}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title ?? `QR code ${value}`}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

export interface LabelLine {
  label: string;
  value: string;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Imprime une étiquette (QR + code + informations) via une iframe isolée :
 * l'interface de l'application n'apparaît pas sur le papier.
 * Le document imprimé est en noir sur blanc (impression thermique / laser).
 */
export function printQrLabel(payload: string, code: string, lines: LabelLine[]) {
  const qr = encodeQr(payload);
  const dim = qr.size + 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${qrSvgPath(qr, 4)}" fill="black"/></svg>`;
  const rows = lines
    .map((l) => `<tr><th>${escapeHtml(l.label)}</th><td>${escapeHtml(l.value)}</td></tr>`)
    .join('');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(code)}</title>
<style>
@page { size: 100mm 60mm; margin: 4mm; }
body { font-family: Inter, system-ui, sans-serif; margin: 0; color: black; background: white; }
.label { display: flex; gap: 4mm; align-items: center; }
.qr svg { width: 40mm; height: 40mm; }
h1 { font-size: 18pt; margin: 0 0 2mm; letter-spacing: 0.5px; }
p.brand { margin: 0 0 2mm; font-size: 8pt; text-transform: uppercase; letter-spacing: 2px; }
table { border-collapse: collapse; font-size: 9pt; }
th { text-align: left; padding-right: 3mm; font-weight: 500; opacity: .7; }
</style></head><body><div class="label"><div class="qr">${svg}</div><div><p class="brand">Artech Marbrerie</p><h1>${escapeHtml(code)}</h1><table>${rows}</table></div></div></body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    notify.error(new Error("L'impression n'est pas disponible sur cet appareil."));
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => frame.remove(), 1000);
    }
  }, 150);
}

export function PrintLabelButton({
  payload,
  code,
  lines,
  variant = 'outline',
}: {
  payload: string;
  code: string;
  lines: LabelLine[];
  variant?: 'outline' | 'secondary' | 'ghost';
}) {
  return (
    <Button variant={variant} onClick={() => printQrLabel(payload, code, lines)}>
      <Printer /> Imprimer l'étiquette
    </Button>
  );
}
