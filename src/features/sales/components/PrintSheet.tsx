import { Printer, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';

const ROOT_ID = 'artech-print-root';

/**
 * Aperçu imprimable plein écran (devis, facture).
 * « Imprimer » ouvre la boîte d'impression du système : choisir « Enregistrer au format PDF ».
 * En impression, seul le document est imprimé (le reste de l'application est masqué).
 *
 * Solution d'attente : @react-pdf/renderer n'est pas installé dans le projet.
 */
export function PrintSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const previous = document.title;
    document.title = title; // nom de fichier proposé par « Enregistrer en PDF »
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.title = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [title, onClose]);

  return createPortal(
    <div
      id={ROOT_ID}
      role="dialog"
      aria-modal="true"
      aria-label={`Aperçu : ${title}`}
      className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 backdrop-blur"
    >
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm; }
          body > *:not(#${ROOT_ID}) { display: none !important; }
          #${ROOT_ID} { position: static !important; overflow: visible !important; background: none !important; backdrop-filter: none !important; }
          #${ROOT_ID} [data-print-hide] { display: none !important; }
          #${ROOT_ID} [data-paper] { box-shadow: none !important; border: 0 !important; margin: 0 !important; max-width: none !important; padding: 0 !important; }
        }
      `}</style>
      <div
        data-print-hide
        className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-popover/95 px-4 py-2"
      >
        <span className="truncate font-display font-semibold">{title}</span>
        <div className="flex gap-2">
          <Button onClick={() => window.print()}>
            <Printer /> Imprimer / PDF
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fermer l'aperçu">
            <X />
          </Button>
        </div>
      </div>
      {/* Le papier est toujours en thème clair (jetons .light), quel que soit le thème de l'app. */}
      <div
        data-paper
        className="light mx-auto my-6 max-w-[210mm] rounded-card border border-border bg-background p-6 text-foreground shadow-soft md:p-10"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
