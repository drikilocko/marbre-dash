import { ChevronDown, ChevronRight, Network, Plus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { Employee } from '@/domain';
import { cn } from '@/lib/cn';
import { Segmented } from '../components/Bits';
import { useHrLookups } from '../hooks/useHr';
import { fullName } from '../lib/labels';

interface Node {
  employee: Employee;
  children: Node[];
}

function buildTree(list: Employee[]): Node[] {
  const ids = new Set(list.map((e) => e.id));
  const byManager = new Map<string | null, Employee[]>();
  for (const e of list) {
    const key =
      e.manager_id && ids.has(e.manager_id) && e.manager_id !== e.id ? e.manager_id : null;
    byManager.set(key, [...(byManager.get(key) ?? []), e]);
  }
  const seen = new Set<string>();
  const make = (e: Employee): Node => {
    seen.add(e.id);
    return {
      employee: e,
      children: (byManager.get(e.id) ?? []).filter((c) => !seen.has(c.id)).map(make),
    };
  };
  return (byManager.get(null) ?? []).map(make);
}

function countAll(n: Node): number {
  return n.children.reduce((s, c) => s + 1 + countAll(c), 0);
}

interface Ctx {
  open: (id: string) => void;
  title: (positionId: string) => string;
}

function NodeCard({ n, compact, ctx }: { n: Node; compact?: boolean; ctx: Ctx }) {
  return (
    <button
      type="button"
      onClick={() => ctx.open(n.employee.id)}
      className={cn(
        'glass card-hover flex items-center gap-3 rounded-card border border-border p-3 text-left',
        compact ? 'w-full' : 'w-56',
      )}
    >
      <Avatar name={fullName(n.employee)} src={n.employee.photo_url} className="h-10 w-10" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{fullName(n.employee)}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {ctx.title(n.employee.position_id)}
        </span>
        {n.children.length > 0 && (
          <span className="block text-xs text-primary-ink">{countAll(n)} personne(s)</span>
        )}
      </span>
    </button>
  );
}

/** Bureau : arbre de haut en bas avec connecteurs. */
function Branch({
  n,
  ctx,
  first,
  last,
  single,
}: {
  n: Node;
  ctx: Ctx;
  first?: boolean;
  last?: boolean;
  single?: boolean;
}) {
  return (
    <li
      className={cn(
        'relative flex flex-col items-center px-2 pt-6 before:absolute before:left-1/2 before:top-0 before:h-6 before:border-l before:border-border',
        !single && 'after:absolute after:top-0 after:border-t after:border-border',
        !single &&
          (first
            ? 'after:left-1/2 after:right-0'
            : last
              ? 'after:left-0 after:right-1/2'
              : 'after:inset-x-0'),
      )}
    >
      <NodeCard n={n} ctx={ctx} />
      {n.children.length > 0 && (
        <ul className="relative flex pt-6 before:absolute before:left-1/2 before:top-0 before:h-6 before:border-l before:border-border">
          {n.children.map((c, i) => (
            <Branch
              key={c.employee.id}
              n={c}
              ctx={ctx}
              first={i === 0}
              last={i === n.children.length - 1}
              single={n.children.length === 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Téléphone : liste indentée repliable. */
function MobileBranch({ n, depth, ctx }: { n: Node; depth: number; ctx: Ctx }) {
  const [open, setOpen] = useState(depth < 1);
  return (
    <li>
      <div className="flex items-center gap-1" style={{ paddingLeft: depth * 16 }}>
        {n.children.length ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={open ? 'Replier' : 'Déplier'}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown /> : <ChevronRight />}
          </Button>
        ) : (
          <span className="w-11 shrink-0" />
        )}
        <NodeCard n={n} compact ctx={ctx} />
      </div>
      {open && n.children.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {n.children.map((c) => (
            <MobileBranch key={c.employee.id} n={c} depth={depth + 1} ctx={ctx} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function OrgChartPage() {
  const navigate = useNavigate();
  const lk = useHrLookups();
  const [view, setView] = useState<'tree' | 'departments'>('tree');
  const tree = useMemo(() => buildTree(lk.active), [lk.active]);
  const ctx: Ctx = { open: (id) => navigate(`/rh/employes/${id}`), title: lk.positionTitle };

  const body = lk.employees.isPending ? (
    <Card>
      <LoadingState rows={6} />
    </Card>
  ) : lk.employees.isError ? (
    <Card>
      <ErrorState error={lk.employees.error} onRetry={() => void lk.employees.refetch()} />
    </Card>
  ) : tree.length === 0 ? (
    <Card>
      <EmptyState
        icon={Network}
        title="Aucun employé"
        description="L’organigramme se construit à partir des responsables de chaque employé."
        action={
          <Button onClick={() => navigate('/rh/employes/nouveau')}>
            <Plus /> Nouvel employé
          </Button>
        }
      />
    </Card>
  ) : view === 'departments' ? (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {(lk.departments.data ?? []).map((d) => {
        const members = lk.active.filter((e) => e.department_id === d.id);
        return (
          <Card key={d.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold">{d.name}</span>
              <span className="text-xs text-muted-foreground">
                <Users className="mr-1 inline h-3.5 w-3.5" />
                {members.length}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">Responsable : {lk.name(d.manager_id)}</p>
            <ul className="flex flex-col gap-2">
              {members.map((e) => (
                <li key={e.id}>
                  <NodeCard n={{ employee: e, children: [] }} compact ctx={ctx} />
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  ) : (
    <>
      <Card className="scrollbar-thin hidden overflow-x-auto p-6 md:block">
        <ul className="mx-auto flex w-max justify-center [&>li]:before:hidden">
          {tree.map((n) => (
            <Branch key={n.employee.id} n={n} ctx={ctx} single />
          ))}
        </ul>
      </Card>
      <ul className="flex flex-col gap-2 md:hidden">
        {tree.map((n) => (
          <MobileBranch key={n.employee.id} n={n} depth={0} ctx={ctx} />
        ))}
      </ul>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Organigramme"
        description="Hiérarchie construite à partir du responsable de chaque employé."
        icon={Network}
        actions={
          <Segmented
            label="Vue"
            value={view}
            onChange={setView}
            options={[
              { value: 'tree', label: 'Hiérarchie' },
              { value: 'departments', label: 'Départements' },
            ]}
          />
        }
      />
      {body}
    </div>
  );
}
