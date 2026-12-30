import { motion } from 'framer-motion';
import { Construction, Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { navItemForPath, sectionLabel } from '@/app/registry';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from './PageHeader';

/** Page affichée pour les entrées de menu dont le module n'est pas encore livré. */
export default function UnderConstruction() {
  const { pathname } = useLocation();
  const item = navItemForPath(pathname);
  const Icon = item?.icon ?? Construction;
  return (
    <div>
      <PageHeader
        title={item?.label ?? 'Module en construction'}
        description={item ? sectionLabel(item.section) : undefined}
        icon={Icon}
      />
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <Card className="relative overflow-hidden p-8 md:p-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative flex flex-col items-start gap-5 md:max-w-2xl">
            <Badge tone="gold">
              <Sparkles className="h-3.5 w-3.5" /> Module en construction
            </Badge>
            <h2 className="font-display text-2xl font-semibold md:text-3xl">
              {item?.description ?? 'Cette page arrive très bientôt.'}
            </h2>
            <p className="text-muted-foreground">
              Les données de démonstration sont déjà prêtes dans la base. Cet écran sera livré dans
              une prochaine phase.
            </p>
            {item?.planned && item.planned.length > 0 && (
              <ul className="flex flex-col gap-2 text-sm">
                {item.planned.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
