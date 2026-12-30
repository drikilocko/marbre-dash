import { Camera, FileText, ImageOff, Paperclip, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Can } from '@/auth/Can';
import { EmptyState, notify, QueryState, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useDataSource } from '@/data';
import { useList, useRemove, useRestore } from '@/data/hooks';
import { useQueryClient } from '@tanstack/react-query';
import type { DocumentFile } from '@/domain';
import { cn } from '@/lib/cn';
import { formatDate, formatNumber } from '@/lib/format';
import { attachFile } from '../api/service';

export const PHASES = [
  { id: 'avant', label: 'Avant' },
  { id: 'pendant', label: 'Pendant' },
  { id: 'apres', label: 'Après' },
] as const;
export type Phase = (typeof PHASES)[number]['id'];

/** Bouton « Prendre une photo » : ouvre l'appareil photo sur téléphone (input capture). */
export function PhotoCaptureButton({
  projectId,
  phase,
  size = 'default',
  label = 'Prendre une photo',
  variant = 'outline',
  className,
}: {
  projectId: string;
  phase: Phase;
  size?: 'default' | 'lg' | 'xl';
  variant?: 'primary' | 'outline' | 'secondary';
  label?: string;
  className?: string;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files))
        await attachFile(ds, f, { entity: 'projects', entity_id: projectId, category: 'photo', phase });
      await qc.invalidateQueries({ queryKey: ['documents'] });
      notify.success(
        files.length > 1 ? `${files.length} photos enregistrées` : 'Photo enregistrée',
        `Phase « ${PHASES.find((p) => p.id === phase)?.label} ».`,
      );
    } catch (e) {
      notify.error(e, "Échec de l'enregistrement de la photo");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Can I="documents.create">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void onFiles(e.target.files)}
      />
      <Button size={size} variant={variant} loading={busy} onClick={() => input.current?.click()} className={className}>
        <Camera /> {label}
      </Button>
    </Can>
  );
}

/** Galerie avant / pendant / après + plans et documents d'un projet. */
export function PhotoGallery({ projectId }: { projectId: string }) {
  const docs = useList('documents', {
    where: { entity: 'projects', entity_id: projectId },
    orderBy: { field: 'created_at', direction: 'desc' },
  });
  const ds = useDataSource();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const remove = useRemove('documents');
  const restore = useRestore('documents');
  const [phase, setPhase] = useState<Phase>('avant');
  const [preview, setPreview] = useState<DocumentFile | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const del = async (d: DocumentFile) => {
    if (!(await confirm({ title: `Supprimer « ${d.name} » ?`, destructive: true, confirmLabel: 'Supprimer' })))
      return;
    try {
      await remove.mutateAsync(d.id);
      setPreview(null);
      notify.undoable('Document supprimé', () => void restore.mutateAsync(d.id));
    } catch (e) {
      notify.error(e);
    }
  };

  const uploadDocs = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      for (const f of Array.from(files))
        await attachFile(ds, f, {
          entity: 'projects',
          entity_id: projectId,
          category: f.type.startsWith('image/') ? 'photo' : 'plan',
          phase: f.type.startsWith('image/') ? phase : null,
        });
      await qc.invalidateQueries({ queryKey: ['documents'] });
      notify.success('Document(s) ajouté(s)');
    } catch (e) {
      notify.error(e);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <QueryState query={docs}>
      {(all) => {
        const photos = all.filter((d) => d.mime_type.startsWith('image/'));
        const others = all.filter((d) => !d.mime_type.startsWith('image/'));
        const shown = photos.filter((d) => (d.phase ?? 'pendant') === phase);
        return (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1 rounded-control border border-border bg-muted/50 p-1" role="tablist">
                {PHASES.map((p) => {
                  const n = photos.filter((d) => (d.phase ?? 'pendant') === p.id).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={phase === p.id}
                      onClick={() => setPhase(p.id)}
                      className={cn(
                        'min-h-11 rounded-sm px-4 text-sm font-medium text-muted-foreground md:min-h-9',
                        phase === p.id && 'bg-background text-foreground shadow-sm',
                      )}
                    >
                      {p.label} <span className="num text-xs">({n})</span>
                    </button>
                  );
                })}
              </div>
              <PhotoCaptureButton projectId={projectId} phase={phase} label="Ajouter une photo" />
            </div>

            {shown.length === 0 ? (
              <EmptyState
                icon={ImageOff}
                title={`Aucune photo « ${PHASES.find((p) => p.id === phase)?.label.toLowerCase()} »`}
                description="Les photos prises sur le chantier apparaissent ici."
              />
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {shown.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => setPreview(d)}
                      className="group block w-full overflow-hidden rounded-card border border-border"
                    >
                      <img
                        src={d.storage_path}
                        alt={d.name}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <span className="block truncate px-2 py-1.5 text-left text-xs text-muted-foreground">
                        {formatDate(d.created_at, 'medium')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-semibold">Plans et documents</h4>
                <Can I="documents.create">
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    accept="application/pdf,image/*,.dwg,.dxf"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(e) => void uploadDocs(e.target.files)}
                  />
                  <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                    <Paperclip /> Joindre
                  </Button>
                </Can>
              </div>
              {others.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun plan joint.</p>
              ) : (
                <ul className="divide-y divide-border/60 rounded-card border border-border">
                  {others.map((d) => (
                    <li key={d.id} className="flex min-h-12 items-center gap-3 px-3">
                      <FileText className="h-4 w-4 shrink-0 text-primary-ink" />
                      <a
                        href={d.storage_path}
                        download={d.name}
                        className="min-w-0 flex-1 truncate text-sm hover:underline"
                      >
                        {d.name}
                      </a>
                      <span className="num text-xs text-muted-foreground">
                        {formatNumber(Math.round(d.size_bytes / 1024))} Ko
                      </span>
                      <Can I="documents.delete">
                        <Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${d.name}`} onClick={() => void del(d)}>
                          <Trash2 />
                        </Button>
                      </Can>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
              <DialogContent className="max-w-3xl">
                <DialogTitle>{preview?.name}</DialogTitle>
                {preview && (
                  <>
                    <img src={preview.storage_path} alt={preview.name} className="max-h-[70dvh] w-full rounded-control object-contain" />
                    <Can I="documents.delete">
                      <Button variant="outline" onClick={() => void del(preview)} className="self-start">
                        <Trash2 /> Supprimer la photo
                      </Button>
                    </Can>
                  </>
                )}
              </DialogContent>
            </Dialog>
          </div>
        );
      }}
    </QueryState>
  );
}
