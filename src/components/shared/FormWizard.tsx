import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/cn';

export interface WizardStep {
  id: string;
  title: string;
  description?: string;
  content: ReactNode;
  /**
   * Validation avant de passer à l'étape suivante.
   * Avec React Hook Form : `validate: () => form.trigger(['client_id', 'site_address'])`.
   */
  validate?: () => boolean | Promise<boolean>;
}

interface FormWizardProps {
  steps: WizardStep[];
  onSubmit: () => void | Promise<void>;
  submitLabel?: string;
  submitting?: boolean;
  onCancel?: () => void;
  className?: string;
}

/**
 * Formulaire long découpé en étapes, avec barre de progression (principe « 3 clics »).
 * À placer dans un <form> React Hook Form si besoin ; les boutons sont de type "button"
 * sauf le dernier qui appelle `onSubmit`.
 */
export function FormWizard({
  steps,
  onSubmit,
  submitLabel = 'Enregistrer',
  submitting,
  onCancel,
  className,
}: FormWizardProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [checking, setChecking] = useState(false);
  const step = steps[index]!;
  const isLast = index === steps.length - 1;

  const next = async () => {
    setChecking(true);
    try {
      const ok = step.validate ? await step.validate() : true;
      if (!ok) return;
      if (isLast) await onSubmit();
      else {
        setDirection(1);
        setIndex((i) => i + 1);
      }
    } finally {
      setChecking(false);
    }
  };
  const prev = () => {
    setDirection(-1);
    setIndex((i) => Math.max(0, i - 1));
  };

  return (
    <div className={cn('flex flex-col gap-5', className)}>
      {/* Progression */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Étape {index + 1} sur {steps.length}
          </span>
          <span className="font-medium text-foreground">{step.title}</span>
        </div>
        <Progress value={((index + 1) / steps.length) * 100} />
        <ol className="hidden items-center gap-2 md:flex" aria-label="Étapes">
          {steps.map((s, i) => (
            <li key={s.id} className="flex flex-1 items-center gap-2 text-xs">
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
                  i < index && 'border-primary bg-primary text-primary-foreground',
                  i === index && 'border-primary text-primary-ink',
                  i > index && 'border-border text-muted-foreground',
                )}
                aria-current={i === index ? 'step' : undefined}
              >
                {i < index ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  'truncate',
                  i === index ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {s.title}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* Contenu */}
      <div className="relative min-h-[120px] overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step.id}
            custom={direction}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.18 }}
            className="flex flex-col gap-4"
          >
            {step.description && (
              <p className="text-sm text-muted-foreground">{step.description}</p>
            )}
            {step.content}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Navigation */}
      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Annuler
            </Button>
          )}
          {index > 0 && (
            <Button type="button" variant="outline" onClick={prev}>
              <ChevronLeft /> Précédent
            </Button>
          )}
        </div>
        <Button
          type="button"
          size="lg"
          onClick={() => void next()}
          loading={checking || (isLast && submitting)}
        >
          {isLast ? submitLabel : 'Suivant'}
          {!isLast && <ChevronRight />}
        </Button>
      </div>
    </div>
  );
}
