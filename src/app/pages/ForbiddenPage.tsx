import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/States';

export function ForbiddenPage() {
  return (
    <Card>
      <EmptyState
        icon={Lock}
        title="Accès refusé"
        description="Votre rôle ne permet pas d'ouvrir cette page. Demandez l'accès à un administrateur."
        action={
          <Button asChild variant="outline">
            <Link to="/">Retour à l'accueil</Link>
          </Button>
        }
      />
    </Card>
  );
}
