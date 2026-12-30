import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  FolderKanban,
  Layers,
  Moon,
  Receipt,
  Sun,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { commandActions, visibleNav } from '@/app/registry';
import { useAuth } from '@/auth/AuthContext';
import { hasPermission } from '@/auth/rbac';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useDataSource } from '@/data/DataContext';
import type { DataSource } from '@/data/repository';
import { normalizeText } from '@/data/shared';
import { formatDate, formatM2, formatMoney } from '@/lib/format';
import { useUiStore } from '@/stores/ui';

interface Hit {
  id: string;
  label: string;
  sub?: string;
  path: string;
  icon: LucideIcon;
  group: string;
}

const ENTITY_WORDS: Record<string, string> = {
  facture: 'invoices',
  factures: 'invoices',
  devis: 'quotes',
  client: 'clients',
  clients: 'clients',
  projet: 'projects',
  projets: 'projects',
  chantier: 'projects',
  chantiers: 'projects',
  employe: 'employees',
  employes: 'employees',
  tranche: 'slabs',
  tranches: 'slabs',
};
const UNPAID_WORDS = new Set(['impayee', 'impayees', 'impaye', 'retard', 'relance']);

/**
 * Recherche universelle « langage naturel » simple :
 * « facture Benali impayée » → factures non soldées du client « Benali ».
 */
export async function universalSearch(
  ds: DataSource,
  permissions: readonly string[],
  raw: string,
): Promise<Hit[]> {
  const tokens = normalizeText(raw).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const entity = tokens.map((t) => ENTITY_WORDS[t]).find(Boolean);
  const unpaid = tokens.some((t) => UNPAID_WORDS.has(t));
  const rest = tokens
    .filter((t) => !ENTITY_WORDS[t] && !UNPAID_WORDS.has(t) && t !== 'en')
    .join(' ');
  const want = (e: string) => !entity || entity === e;
  const can = (p: string) => hasPermission(permissions, p);
  const hits: Hit[] = [];
  const jobs: Promise<void>[] = [];

  if (want('clients') && can('clients.view') && rest)
    jobs.push(
      ds
        .repo('clients')
        .list({ search: rest, limit: 6 })
        .then((rows) => {
          rows.forEach((c) =>
            hits.push({
              id: c.id,
              label: c.name,
              sub: `${c.code} · ${c.phone}`,
              path: `/clients/${c.id}`,
              icon: Users,
              group: 'Clients',
            }),
          );
        }),
    );
  if (want('projects') && can('projects.view') && rest)
    jobs.push(
      ds
        .repo('projects')
        .list({ search: rest, limit: 6 })
        .then((rows) => {
          rows.forEach((p) =>
            hits.push({
              id: p.id,
              label: p.name,
              sub: p.code,
              path: `/projets/${p.id}`,
              icon: FolderKanban,
              group: 'Projets',
            }),
          );
        }),
    );
  if (want('employees') && can('hr.employees.view') && rest)
    jobs.push(
      ds
        .repo('employees')
        .list({ search: rest, limit: 6 })
        .then((rows) => {
          rows.forEach((e) =>
            hits.push({
              id: e.id,
              label: `${e.first_name} ${e.last_name}`,
              sub: e.matricule,
              path: `/rh/employes/${e.id}`,
              icon: UserRound,
              group: 'Employés',
            }),
          );
        }),
    );
  if (want('slabs') && can('stock.view') && rest)
    jobs.push(
      ds
        .repo('slabs')
        .list({ search: rest, limit: 6 })
        .then((rows) => {
          rows.forEach((s) =>
            hits.push({
              id: s.id,
              label: s.code,
              sub: `${formatM2(s.area_m2)} · ${s.status}`,
              path: `/stock/tranches/${s.id}`,
              icon: Layers,
              group: 'Tranches',
            }),
          );
        }),
    );
  if ((want('invoices') || want('quotes')) && (can('invoices.view') || can('quotes.view'))) {
    jobs.push(
      (async () => {
        const clientIds =
          rest && can('clients.view')
            ? (await ds.repo('clients').list({ search: rest, limit: 20 })).map((c) => c.id)
            : [];
        if (want('invoices') && can('invoices.view') && (rest || unpaid)) {
          const byClient = clientIds.length
            ? await ds.repo('invoices').list({ where: { client_id: clientIds } })
            : [];
          const byNumber = rest ? await ds.repo('invoices').list({ search: rest, limit: 6 }) : [];
          const all = [...new Map([...byClient, ...byNumber].map((i) => [i.id, i])).values()]
            .filter(
              (i) => !unpaid || ['emise', 'partiellement_payee', 'en_retard'].includes(i.status),
            )
            .slice(0, 8);
          all.forEach((i) =>
            hits.push({
              id: i.id,
              label: i.number,
              sub: `${formatMoney(i.total - i.amount_paid)} restant · échéance ${formatDate(i.due_date)}`,
              path: `/factures/${i.id}`,
              icon: Receipt,
              group: 'Factures',
            }),
          );
        }
        if (want('quotes') && can('quotes.view') && rest && !unpaid) {
          const byClient = clientIds.length
            ? await ds.repo('quotes').list({ where: { client_id: clientIds }, limit: 6 })
            : [];
          const byNumber = await ds.repo('quotes').list({ search: rest, limit: 6 });
          [...new Map([...byClient, ...byNumber].map((q) => [q.id, q])).values()]
            .slice(0, 6)
            .forEach((q) =>
              hits.push({
                id: q.id,
                label: q.number,
                sub: formatMoney(q.total),
                path: `/devis/${q.id}`,
                icon: FileText,
                group: 'Devis',
              }),
            );
        }
      })(),
    );
  }
  await Promise.allSettled(jobs);
  return hits;
}

/** Palette de commandes Ctrl+K : navigation, actions rapides, recherche dans les données. */
export function CommandPalette() {
  const open = useUiStore((s) => s.commandOpen);
  const setOpen = useUiStore((s) => s.setCommandOpen);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const navigate = useNavigate();
  const ds = useDataSource();
  const { session } = useAuth();
  const perms = session?.permissions ?? [];
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUiStore.getState().commandOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const { data: hits = [], isFetching } = useQuery({
    queryKey: ['universal-search', deferred, session?.user.id],
    queryFn: () => universalSearch(ds, perms, deferred),
    enabled: open && deferred.length >= 2,
    staleTime: 10_000,
  });

  const go = (path: string) => {
    setOpen(false);
    setQuery('');
    navigate(path);
  };

  const nav = visibleNav(perms);
  const actions = commandActions.filter((a) => !a.permission || hasPermission(perms, a.permission));
  const groups = [...new Set(hits.map((h) => h.group))];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent hideClose className="overflow-hidden p-0 md:max-w-2xl">
        <DialogTitle className="sr-only">Recherche universelle</DialogTitle>
        <DialogDescription className="sr-only">
          Rechercher un client, un projet, une facture, un employé ou une page.
        </DialogDescription>
        <Command shouldFilter={false} label="Recherche universelle">
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="« facture Agbodjan impayée », « tranche TR-00042 », « Paie »…"
            autoFocus
          />
          <CommandList>
            <CommandEmpty>{isFetching ? 'Recherche…' : 'Aucun résultat.'}</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g} heading={g}>
                {hits
                  .filter((h) => h.group === g)
                  .map((h) => {
                    const Icon = h.icon;
                    return (
                      <CommandItem
                        key={`${g}-${h.id}`}
                        value={`${g}-${h.id}`}
                        onSelect={() => go(h.path)}
                      >
                        <Icon />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate">{h.label}</span>
                          {h.sub && (
                            <span className="truncate text-xs text-muted-foreground">{h.sub}</span>
                          )}
                        </span>
                      </CommandItem>
                    );
                  })}
              </CommandGroup>
            ))}
            {actions.filter((a) => matches(query, a.label, a.keywords)).length > 0 && (
              <CommandGroup heading="Actions rapides">
                {actions
                  .filter((a) => matches(query, a.label, a.keywords))
                  .map((a) => {
                    const Icon = a.icon;
                    return (
                      <CommandItem key={a.id} value={a.id} onSelect={() => go(a.path)}>
                        <Icon /> {a.label}
                      </CommandItem>
                    );
                  })}
              </CommandGroup>
            )}
            <CommandGroup heading="Aller à">
              {nav
                .filter((n) => matches(query, n.label, n.keywords))
                .map((n) => {
                  const Icon = n.icon;
                  return (
                    <CommandItem key={n.id} value={n.id} onSelect={() => go(n.path)}>
                      <Icon /> {n.label}
                    </CommandItem>
                  );
                })}
              {matches(query, 'thème mode clair sombre') && (
                <CommandItem
                  value="theme"
                  onSelect={() => {
                    toggleTheme();
                    setOpen(false);
                  }}
                >
                  {theme === 'dark' ? <Sun /> : <Moon />}{' '}
                  {theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function matches(query: string, label: string, keywords: string[] = []): boolean {
  const q = normalizeText(query.trim());
  if (!q) return true;
  const hay = normalizeText([label, ...keywords].join(' '));
  return q.split(/\s+/).every((t) => hay.includes(t));
}
