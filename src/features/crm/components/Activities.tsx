import {
  Bell,
  CheckCircle2,
  Circle,
  Mail,
  MessageCircle,
  NotebookPen,
  PhoneCall,
  Ruler,
  CalendarClock,
  ListTodo,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/auth';
import { EmptyState, ErrorState, LoadingState, notify } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { ACTIVITY_TYPES, Activity } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative, todayIso } from '@/lib/format';
import { useCrmService } from '../api/crmService';

type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_META: Record<ActivityType, { label: string; icon: LucideIcon }> = {
  appel: { label: 'Appel', icon: PhoneCall },
  rdv: { label: 'Rendez-vous', icon: CalendarClock },
  metre: { label: 'Prise de mesures', icon: Ruler },
  relance: { label: 'Relance', icon: Bell },
  email: { label: 'E-mail', icon: Mail },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle },
  note: { label: 'Note', icon: NotebookPen },
  tache: { label: 'Tâche', icon: ListTodo },
};

/** Liste d'activités (notes, appels, rappels) avec case « fait ». */
export function ActivityList({
  query,
  showLinks = false,
  clientName,
}: {
  query: {
    data: Activity[] | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  showLinks?: boolean;
  clientName?: (id: string | null) => string | null;
}) {
  const service = useCrmService();
  const canUpdate = usePermission('leads.update');
  const now = new Date();
  if (query.isPending) return <LoadingState rows={3} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const list = query.data ?? [];
  if (list.length === 0)
    return <EmptyState icon={NotebookPen} title="Rien de prévu" className="py-8" />;
  return (
    <ul className="flex flex-col gap-2">
      {list.map((a) => {
        const meta = ACTIVITY_META[a.type];
        const late = !a.done_at && a.due_at && a.due_at < now.toISOString();
        const who = clientName?.(a.client_id);
        return (
          <li
            key={a.id}
            className="flex items-start gap-3 rounded-control border border-border p-3"
          >
            <button
              type="button"
              disabled={!canUpdate}
              onClick={async () => {
                try {
                  await service.toggleActivity(a);
                } catch (e) {
                  notify.error(e);
                }
              }}
              aria-label={
                a.done_at ? `Marquer « ${a.subject} » à faire` : `Marquer « ${a.subject} » fait`
              }
              className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center text-primary-ink"
            >
              {a.done_at ? (
                <CheckCircle2 className="h-5 w-5 text-success" />
              ) : (
                <Circle className="h-5 w-5" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-sm font-medium',
                  a.done_at && 'text-muted-foreground line-through',
                )}
              >
                <meta.icon
                  className="mr-1.5 inline h-4 w-4 align-[-3px] text-primary-ink"
                  aria-hidden
                />
                {a.subject}
              </p>
              {a.description && <p className="text-xs text-muted-foreground">{a.description}</p>}
              <p className={cn('text-xs', late ? 'text-danger' : 'text-muted-foreground')}>
                {meta.label}
                {a.due_at && ` · ${formatDateTime(a.due_at)} (${formatRelative(a.due_at, now)})`}
                {showLinks && a.client_id && (
                  <>
                    {' · '}
                    <Link
                      to={`/clients/${a.client_id}`}
                      className="text-primary-ink hover:underline"
                    >
                      {who ?? 'Fiche client'}
                    </Link>
                  </>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const QUICK: ActivityType[] = ['appel', 'metre', 'rdv', 'relance', 'whatsapp', 'note'];

/** Nouvelle note / tâche / rappel : type en 1 clic, sujet pré-rempli, échéance demain 9 h. */
export function ActivityDialog({
  clientId,
  leadId,
  defaultSubject,
  onClose,
}: {
  clientId?: string | null;
  leadId?: string | null;
  defaultSubject?: string;
  onClose: () => void;
}) {
  const service = useCrmService();
  const [type, setType] = useState<ActivityType>('appel');
  const [subject, setSubject] = useState(defaultSubject ?? '');
  const [description, setDescription] = useState('');
  const tomorrow = new Date(Date.parse(`${todayIso()}T09:00:00Z`) + 86_400_000);
  const [due, setDue] = useState(tomorrow.toISOString().slice(0, 16));
  const [saving, setSaving] = useState(false);
  const isNote = type === 'note';

  const save = async () => {
    setSaving(true);
    try {
      await service.createActivity({
        type,
        subject: subject.trim() || ACTIVITY_META[type].label,
        description: description.trim() || null,
        client_id: clientId ?? null,
        lead_id: leadId ?? null,
        due_at: isNote ? null : new Date(`${due}:00Z`).toISOString(),
        done_at: isNote ? new Date().toISOString() : null,
      });
      notify.success(isNote ? 'Note ajoutée' : 'Rappel programmé');
      onClose();
    } catch (e) {
      notify.error(e, 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Note, tâche ou rappel</DialogTitle>
          <DialogDescription>
            Un rappel apparaît dans l'agenda et les notifications.
          </DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Type" className="grid grid-cols-3 gap-2">
          {QUICK.map((t) => {
            const M = ACTIVITY_META[t];
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                onClick={() => setType(t)}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-control border text-xs transition-colors',
                  type === t
                    ? 'border-primary bg-primary/15 text-primary-ink'
                    : 'border-border text-muted-foreground hover:border-primary/40',
                )}
              >
                <M.icon className="h-5 w-5" />
                {M.label}
              </button>
            );
          })}
        </div>
        <FormField label="Objet">
          <Input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={ACTIVITY_META[type].label}
            autoFocus
          />
        </FormField>
        {!isNote && (
          <FormField label="Quand ?">
            <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </FormField>
        )}
        <FormField label="Détails">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </FormField>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button size="lg" loading={saving} onClick={() => void save()}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
