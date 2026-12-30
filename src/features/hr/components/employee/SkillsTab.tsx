import { Plus, Star } from 'lucide-react';
import { useState } from 'react';
import { Can } from '@/auth/Can';
import { EmptyState, notify, QueryState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useList, useUpdate } from '@/data/hooks';
import { MACHINE_TYPE_LABELS, MACHINE_TYPES, type Employee } from '@/domain';
import { cn } from '@/lib/cn';
import { todayIso } from '@/lib/format';
import { EntityFormDialog } from '../EntityFormDialog';
import { useHrAccess, useHrLookups } from '../../hooks/useHr';
import { SKILL_LEVELS } from '../../lib/labels';

export const SKILL_KEYS = MACHINE_TYPES.filter((m) => m !== 'autre');

/** Sélecteur de niveau 0 à 4 (gros boutons tactiles). */
export function SkillLevelPicker({
  value,
  onChange,
  disabled,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[0, 1, 2, 3, 4].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          title={SKILL_LEVELS[n]}
          disabled={disabled}
          onClick={() => onChange(n)}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-control border text-sm font-semibold transition-colors disabled:cursor-default md:h-9 md:w-9',
            n <= value && n > 0
              ? 'border-primary bg-primary/20 text-primary-ink'
              : 'border-border text-muted-foreground',
            value === n && 'ring-2 ring-ring/40',
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export function SkillsTab({ employee }: { employee: Employee }) {
  const access = useHrAccess();
  const lk = useHrLookups();
  const update = useUpdate('employees');
  const evaluations = useList('evaluations', {
    where: { employee_id: employee.id },
    orderBy: { field: 'year', direction: 'desc' },
  });
  const [evalOpen, setEvalOpen] = useState(false);

  const setLevel = async (key: string, level: number) => {
    try {
      await update.mutateAsync({
        id: employee.id,
        patch: { skills: { ...employee.skills, [key]: level } },
      });
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Compétences par machine</CardTitle>
          <CardDescription>
            0 non formé · 1 débutant · 2 autonome · 3 confirmé · 4 formateur
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border/60">
            {SKILL_KEYS.map((k) => (
              <li
                key={k}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm font-medium">{MACHINE_TYPE_LABELS[k]}</span>
                <SkillLevelPicker
                  label={MACHINE_TYPE_LABELS[k]}
                  value={employee.skills[k] ?? 0}
                  disabled={!access.updateEmployee || update.isPending}
                  onChange={(v) => void setLevel(k, v)}
                />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Évaluations annuelles</CardTitle>
          <Can I="hr.employees.update">
            <Button variant="outline" size="sm" onClick={() => setEvalOpen(true)}>
              <Plus /> Évaluer
            </Button>
          </Can>
        </CardHeader>
        <CardContent>
          <QueryState
            query={evaluations}
            empty={<EmptyState icon={Star} title="Aucune évaluation" className="py-6" />}
          >
            {(rows) => (
              <ul className="flex flex-col gap-3">
                {rows.map((ev) => (
                  <li key={ev.id} className="rounded-control border border-border p-3 text-sm">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium">
                        Année {ev.year} · par {lk.name(ev.evaluator_id)}
                      </span>
                      <Badge
                        tone={ev.score >= 80 ? 'success' : ev.score >= 60 ? 'gold' : 'warning'}
                      >
                        {ev.score} / 100
                      </Badge>
                    </div>
                    {ev.strengths && (
                      <p>
                        <span className="text-muted-foreground">Points forts : </span>
                        {ev.strengths}
                      </p>
                    )}
                    {ev.improvements && (
                      <p>
                        <span className="text-muted-foreground">À améliorer : </span>
                        {ev.improvements}
                      </p>
                    )}
                    {ev.objectives && (
                      <p>
                        <span className="text-muted-foreground">Objectifs : </span>
                        {ev.objectives}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </CardContent>
      </Card>
      <EntityFormDialog
        open={evalOpen}
        onOpenChange={setEvalOpen}
        entity="evaluations"
        title="Évaluation annuelle"
        fields={[
          { name: 'year', label: 'Année', type: 'number', required: true },
          { name: 'score', label: 'Note (0 à 100)', type: 'number', required: true },
          { name: 'evaluator_id', label: 'Évaluateur', type: 'employee' },
          { name: 'strengths', label: 'Points forts', type: 'textarea' },
          { name: 'improvements', label: 'Axes d’amélioration', type: 'textarea' },
          { name: 'objectives', label: 'Objectifs', type: 'textarea' },
        ]}
        defaults={{ year: Number(todayIso().slice(0, 4)), evaluator_id: employee.manager_id }}
        fixed={{ employee_id: employee.id }}
      />
    </div>
  );
}
