import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useList } from '@/data/hooks';

const NONE = '__none';

/** Liste déroulante des employés actifs (tri par nom). */
export function EmployeeSelect({
  value,
  onChange,
  allowNone = false,
  placeholder = 'Choisir un employé…',
  id,
  ...aria
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  allowNone?: boolean;
  placeholder?: string;
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}) {
  const employees = useList('employees', { orderBy: { field: 'last_name' } });
  const list = (employees.data ?? []).filter((e) => e.status !== 'sorti' || e.id === value);
  return (
    <Select
      value={value ?? (allowNone ? NONE : undefined)}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
    >
      <SelectTrigger id={id} {...aria}>
        <SelectValue placeholder={employees.isPending ? 'Chargement…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value={NONE}>—</SelectItem>}
        {list.map((e) => (
          <SelectItem key={e.id} value={e.id}>
            {e.last_name} {e.first_name} · {e.matricule}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
