import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { notify } from '@/components/shared';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useDataSource } from '@/data/DataContext';
import { entities, type EntityName } from '@/domain';
import { useUiStore } from '@/stores/ui';
import { EmployeeSelect } from './EmployeeSelect';

export type FieldType =
  'text' | 'textarea' | 'date' | 'datetime' | 'number' | 'money' | 'select' | 'employee';

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  /** Champ avancé : masqué derrière « Plus d'options » (sauf mode expert). */
  advanced?: boolean;
  placeholder?: string;
}

type Values = Record<string, string>;
const NONE = '__none';

function toInput(fields: FieldDef[], values: Values): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = (values[f.name] ?? '').trim();
    if (raw === '' || raw === NONE) {
      out[f.name] = f.required ? undefined : null;
      continue;
    }
    if (f.type === 'number' || f.type === 'money') out[f.name] = Number(raw.replace(',', '.'));
    else if (f.type === 'datetime') out[f.name] = new Date(raw).toISOString();
    else out[f.name] = raw;
  }
  return out;
}

function toValues(fields: FieldDef[], data: Record<string, unknown>): Values {
  const out: Values = {};
  for (const f of fields) {
    const v = data[f.name];
    if (v === null || v === undefined) out[f.name] = '';
    else if (f.type === 'datetime' && typeof v === 'string') out[f.name] = v.slice(0, 16);
    else out[f.name] = String(v);
  }
  return out;
}

/**
 * Formulaire rapide (création / modification) pour les entités RH simples :
 * EPI, visites, accidents, formations, évaluations, avances… Validation par le schéma Zod
 * du domaine (`entities[x].input`), écriture via le repository.
 */
export function EntityFormDialog({
  open,
  onOpenChange,
  entity,
  title,
  description,
  fields,
  defaults = {},
  fixed = {},
  editId,
  submitLabel = 'Enregistrer',
  onSaved,
  also = [],
  transform,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: EntityName;
  title: string;
  description?: string;
  fields: FieldDef[];
  /** Valeurs initiales (pré-remplissage). */
  defaults?: Record<string, unknown>;
  /** Valeurs imposées non affichées (ex. employee_id de la fiche). */
  fixed?: Record<string, unknown>;
  editId?: string;
  submitLabel?: string;
  onSaved?: (row: { id: string }) => void;
  also?: EntityName[];
  /** Calculs avant validation (ex. mensualité = montant ÷ échéances). */
  transform?: (values: Record<string, unknown>) => Record<string, unknown>;
}) {
  const ds = useDataSource();
  const qc = useQueryClient();
  const expert = useUiStore((s) => s.expertMode);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(toValues(fields, defaults));
      setErrors({});
      setMore(false);
    }
    // Réinitialise à chaque ouverture seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (name: string, v: string) => setValues((s) => ({ ...s, [name]: v }));
  const showAdvanced = expert || more;
  const hasAdvanced = fields.some((f) => f.advanced);

  const submit = async () => {
    const raw = { ...toInput(fields, values), ...fixed };
    const input = transform ? transform(raw) : raw;
    const def = entities[entity];
    const base = def.input as unknown as z.ZodObject<z.ZodRawShape>;
    const schema = editId ? base.partial() : base;
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        errs[key] ??= issue.message === 'Required' ? 'Champ obligatoire' : issue.message;
      }
      setErrors(errs);
      if (fields.some((f) => f.advanced && errs[f.name])) setMore(true);
      return;
    }
    setSaving(true);
    try {
      const repo = ds.repo(entity);
      const row = editId
        ? await repo.update(editId, parsed.data as never)
        : await repo.create(parsed.data as never);
      await Promise.all([entity, ...also].map((e) => qc.invalidateQueries({ queryKey: [e] })));
      notify.success(editId ? 'Modifications enregistrées' : `${def.label.one} enregistré(e)`);
      onSaved?.(row as { id: string });
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  const renderField = (f: FieldDef) => {
    const v = values[f.name] ?? '';
    const common = { label: f.label, required: f.required, error: errors[f.name], hint: f.hint };
    switch (f.type) {
      case 'textarea':
        return (
          <FormField key={f.name} {...common} className="sm:col-span-2">
            <Textarea
              value={v}
              placeholder={f.placeholder}
              onChange={(e) => set(f.name, e.target.value)}
            />
          </FormField>
        );
      case 'select':
        return (
          <FormField key={f.name} {...common}>
            <Select
              value={v || (f.required ? undefined : NONE)}
              onValueChange={(x) => set(f.name, x)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choisir…" />
              </SelectTrigger>
              <SelectContent>
                {!f.required && <SelectItem value={NONE}>—</SelectItem>}
                {f.options?.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        );
      case 'employee':
        return (
          <FormField key={f.name} {...common}>
            <EmployeeSelect
              value={v || null}
              onChange={(id) => set(f.name, id ?? '')}
              allowNone={!f.required}
            />
          </FormField>
        );
      default:
        return (
          <FormField key={f.name} {...common}>
            <Input
              type={
                f.type === 'date'
                  ? 'date'
                  : f.type === 'datetime'
                    ? 'datetime-local'
                    : f.type === 'number' || f.type === 'money'
                      ? 'number'
                      : 'text'
              }
              inputMode={f.type === 'number' || f.type === 'money' ? 'decimal' : undefined}
              value={v}
              placeholder={f.placeholder}
              end={
                f.type === 'money' ? (
                  <span className="pr-3 text-xs text-muted-foreground">FCFA</span>
                ) : undefined
              }
              onChange={(e) => set(f.name, e.target.value)}
            />
          </FormField>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {fields.filter((f) => !f.advanced).map(renderField)}
          {hasAdvanced && !showAdvanced && (
            <Button
              type="button"
              variant="ghost"
              className="justify-start sm:col-span-2"
              onClick={() => setMore(true)}
            >
              <ChevronDown /> Plus d’options
            </Button>
          )}
          {showAdvanced && fields.filter((f) => f.advanced).map(renderField)}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" size="lg" loading={saving}>
              <Save /> {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
