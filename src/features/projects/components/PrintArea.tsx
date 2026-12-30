import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

const PRINT_ID = 'artech-print-projects';

/**
 * Zone imprimable : à l'impression (window.print), seule cette zone est rendue,
 * avec les jetons du thème clair (encre sombre sur papier).
 * À l'écran, la zone est masquée : l'aperçu est fait par la page elle-même.
 */
export function PrintArea({ children }: { children: ReactNode }) {
  return createPortal(
    <>
      <style>{`
        #${PRINT_ID} { display: none; }
        @media print {
          @page { size: A4; margin: 14mm; }
          body::before { display: none !important; }
          body > *:not(#${PRINT_ID}) { display: none !important; }
          #${PRINT_ID} { display: block !important; }
        }
      `}</style>
      <div id={PRINT_ID} className="light bg-background font-sans text-[12px] text-foreground">
        {children}
      </div>
    </>,
    document.body,
  );
}
