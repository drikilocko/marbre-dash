import { Toaster as SonnerToaster, toast } from 'sonner';
import { useUiStore } from '@/stores/ui';
import { errorMessage } from '@/data/repository';

export { toast };

/** Toasts globaux (montés une fois dans AppProviders). */
export function Toaster() {
  const theme = useUiStore((s) => s.theme);
  return (
    <SonnerToaster
      theme={theme}
      position="top-right"
      richColors
      closeButton
      toastOptions={{ className: 'font-sans', duration: 4000 }}
      offset={16}
      mobileOffset={{ top: 12 }}
    />
  );
}

/** Raccourcis homogènes. */
export const notify = {
  success: (message: string, description?: string) => toast.success(message, { description }),
  error: (e: unknown, title = 'Opération impossible') =>
    toast.error(title, { description: errorMessage(e) }),
  info: (message: string, description?: string) => toast(message, { description }),
  /** Toast avec bouton « Annuler » (pour les suppressions logiques). */
  undoable: (message: string, onUndo: () => void) =>
    toast(message, { action: { label: 'Annuler', onClick: onUndo }, duration: 7000 }),
};
