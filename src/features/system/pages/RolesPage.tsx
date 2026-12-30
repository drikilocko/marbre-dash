import { Check, Minus, ShieldCheck } from 'lucide-react';
import { Fragment } from 'react';
import { ACTIONS, ACTION_LABELS, ALL_RESOURCES, RESOURCE_LABELS, hasPermission } from '@/auth/rbac';
import { PageHeader, QueryState } from '@/components/shared';
import { Card } from '@/components/ui/card';
import { useList } from '@/data/hooks';
import { cn } from '@/lib/cn';

/** Matrice des permissions par rôle (lecture). L'édition des rôles personnalisés viendra en phase 6. */
export default function RolesPage() {
  const roles = useList('roles', { orderBy: { field: 'name' } });
  return (
    <div>
      <PageHeader
        title="Rôles & permissions"
        description="Ce que chaque rôle peut voir et faire, module par module."
        icon={ShieldCheck}
      />
      <QueryState query={roles}>
        {(list) => (
          <>
            <div className="mb-6 grid gap-4 md:grid-cols-3">
              {list.map((r) => (
                <Card key={r.id} className="p-5">
                  <div className="font-display text-lg font-semibold">{r.name}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                </Card>
              ))}
            </div>
            <Card className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="h-11 px-4 text-left">Module · action</th>
                    {list.map((r) => (
                      <th key={r.id} className="px-4 text-center">
                        {r.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ALL_RESOURCES.map((res) => (
                    <Fragment key={res}>
                      <tr className="bg-muted/30">
                        <td colSpan={list.length + 1} className="px-4 py-2 font-medium">
                          {RESOURCE_LABELS[res]}
                        </td>
                      </tr>
                      {(res === 'costs' || res === 'dashboard' ? (['view'] as const) : ACTIONS).map(
                        (a) => (
                          <tr key={`${res}.${a}`} className="border-b border-border/50">
                            <td className="px-4 py-2 pl-8 text-muted-foreground">
                              {ACTION_LABELS[a]}
                            </td>
                            {list.map((r) => {
                              const ok = hasPermission(r.permissions, `${res}.${a}`);
                              return (
                                <td key={r.id} className="px-4 py-2 text-center">
                                  {ok ? (
                                    <Check
                                      className={cn('mx-auto h-4 w-4 text-success')}
                                      aria-label="Autorisé"
                                    />
                                  ) : (
                                    <Minus
                                      className="mx-auto h-4 w-4 text-muted-foreground/40"
                                      aria-label="Refusé"
                                    />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ),
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}
