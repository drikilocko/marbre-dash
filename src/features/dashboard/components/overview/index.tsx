import { ChevronDown, ChevronUp, ChevronsUpDown, Clock3, Layers } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { moduleRoutes } from '@/app/registry';
import { usePermission } from '@/auth';
import { EmptyState, ErrorState, Sparkline } from '@/components/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { useList } from '@/data';
import { MATERIAL_FAMILIES, MATERIAL_FAMILY_LABELS } from '@/domain';
import { cn } from '@/lib/cn';
import { formatM2, formatMoney, formatNumber, formatPercent, todayIso } from '@/lib/format';
import { collectSales, shiftDate, type Variation } from './compute';
import { buildRows, sortRows, type MaterialRow, type SortKey, type SortState } from './rows';
import { stoneSwatch } from './stone';

const VISIBLE_ROWS = 8;
const ALL = 'tout';
type FamilyFilter = (typeof MATERIAL_FAMILIES)[number] | typeof ALL;

/** Fiche matière si la route existe dans le registre, sinon la liste du stock. */
function materialHref(id: string): string {
  const detail = ['/stock/matieres/:id', '/stock/materials/:id'].find((p) =>
    moduleRoutes.some((r) => r.path === p),
  );
  return detail ? detail.replace(':id', encodeURIComponent(id)) : '/stock';
}

/** Bloc « Aperçu des matières » du tableau de bord (contrat V2 ↔ V3 : aucun prop). */
export function MarketOverview() {
  const navigate = useNavigate();
  const canCosts = usePermission('costs.view');
  const canQuotes = usePermission('quotes.view');
  const today = todayIso();
  const since = shiftDate(today, -70);

  const materialsQ = useList('materials', { where: { is_active: true } });
  const slabsQ = useList('slabs', { where: { status: ['disponible', 'reservee'] } });
  const quotesQ = useList(
    'quotes',
    { where: { status: 'accepte' }, ranges: [{ field: 'issue_date', gte: since }] },
    { enabled: canQuotes },
  );
  const linesQ = useList('quote_lines', { where: { kind: 'matiere' } }, { enabled: canQuotes });

  const [family, setFamily] = useState<FamilyFilter>(ALL);
  const [sort, setSort] = useState<SortState>({ key: 'sold30', dir: 'desc' });
  const [expanded, setExpanded] = useState(false);

  const rows = useMemo(() => {
    const sales = collectSales(linesQ.data ?? [], quotesQ.data ?? []);
    return buildRows(materialsQ.data ?? [], slabsQ.data ?? [], sales, today);
  }, [materialsQ.data, slabsQ.data, quotesQ.data, linesQ.data, today]);

  const families = useMemo(
    () => MATERIAL_FAMILIES.filter((f) => rows.some((r) => r.family === f)),
    [rows],
  );
  const filtered = useMemo(
    () => sortRows(family === ALL ? rows : rows.filter((r) => r.family === family), sort),
    [rows, family, sort],
  );
  const shown = expanded ? filtered : filtered.slice(0, VISIBLE_ROWS);

  const loading =
    materialsQ.isPending ||
    slabsQ.isPending ||
    (canQuotes && (quotesQ.isPending || linesQ.isPending));
  const error = materialsQ.error ?? slabsQ.error ?? quotesQ.error ?? linesQ.error;

  const toggleSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'name' ? 'asc' : 'desc' },
    );
  const open = (row: MaterialRow) => navigate(materialHref(row.id));
  const onRowKey = (e: KeyboardEvent, row: MaterialRow) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open(row);
    }
  };

  return (
    <section aria-labelledby="market-overview-title" className="flex flex-col gap-3">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" aria-hidden />
            Mises à jour en direct
          </p>
          <h2
            id="market-overview-title"
            className="mt-0.5 text-xl font-semibold tracking-tight text-foreground"
          >
            Aperçu des matières
          </h2>
        </div>
        <div
          role="tablist"
          aria-label="Famille de matière"
          className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 sm:mx-0 sm:px-0"
        >
          {[ALL, ...families].map((f) => {
            const active = family === f;
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFamily(f as FamilyFilter);
                  setExpanded(false);
                }}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-info/15 text-foreground ring-1 ring-inset ring-info/25'
                    : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground',
                )}
              >
                {f === ALL
                  ? 'Tout'
                  : MATERIAL_FAMILY_LABELS[f as Exclude<FamilyFilter, typeof ALL>]}
              </button>
            );
          })}
        </div>
      </header>

      <div className="glass overflow-hidden rounded-2xl">
        {error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              void materialsQ.refetch();
              void slabsQ.refetch();
              if (canQuotes) {
                void quotesQ.refetch();
                void linesQ.refetch();
              }
            }}
          />
        ) : loading ? (
          <OverviewSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={
              rows.length === 0 ? 'Aucune matière active' : 'Aucune matière dans cette famille'
            }
            description="Les matières du stock apparaîtront ici avec leurs ventes et leur disponibilité."
          />
        ) : (
          <>
            {/* Bureau : tableau */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-foreground/[0.06] text-left text-[11px] font-medium text-muted-foreground">
                    <th scope="col" className="w-14 px-4 py-3 font-medium">
                      N°
                    </th>
                    <SortHeader label="Matière" k="name" sort={sort} onSort={toggleSort} />
                    <SortHeader label="Prix / m²" k="salePrice" sort={sort} onSort={toggleSort} />
                    <SortHeader
                      label="7 j"
                      k="var7"
                      sort={sort}
                      onSort={toggleSort}
                      title="Variation des m² vendus sur 7 jours"
                    />
                    <SortHeader
                      label="30 j"
                      k="var30"
                      sort={sort}
                      onSort={toggleSort}
                      title="Variation des m² vendus sur 30 jours"
                    />
                    <SortHeader
                      label="Stock"
                      k="stockM2"
                      sort={sort}
                      onSort={toggleSort}
                      align="right"
                    />
                    <SortHeader
                      label="Tranches dispo"
                      k="slabsAvailable"
                      sort={sort}
                      onSort={toggleSort}
                      align="right"
                    />
                    <SortHeader
                      label="Ventes 30 j"
                      k="sold30"
                      sort={sort}
                      onSort={toggleSort}
                      align="right"
                    />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row, i) => (
                    <tr
                      key={row.id}
                      tabIndex={0}
                      onClick={() => open(row)}
                      onKeyDown={(e) => onRowKey(e, row)}
                      className="cursor-pointer border-b border-foreground/[0.05] transition-colors last:border-0 hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.04] focus-visible:ring-0 focus-visible:ring-offset-0"
                    >
                      <td className="num px-4 py-3 text-xs text-muted-foreground">#{i + 1}</td>
                      <td className="px-3 py-3">
                        <MaterialName row={row} />
                      </td>
                      <td className="num px-3 py-3">
                        <span className="text-foreground">{formatMoney(row.salePrice)}</span>
                        {canCosts && (
                          <span className="block text-[11px] text-muted-foreground">
                            Achat {formatMoney(row.purchasePrice)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <VariationPill v={row.var7} hidden={!canQuotes} />
                      </td>
                      <td className="px-3 py-3">
                        <VariationPill v={row.var30} hidden={!canQuotes} />
                      </td>
                      <td className="num px-3 py-3 text-right text-foreground">
                        {formatM2(row.stockM2, 1)}
                      </td>
                      <td className="num px-3 py-3 text-right text-foreground">
                        {formatNumber(row.slabsAvailable)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="ml-auto flex items-center justify-end gap-3">
                          <span className="num text-xs text-muted-foreground">
                            {canQuotes ? formatM2(row.sold30, 1) : '—'}
                          </span>
                          <div className="w-24">
                            <Sparkline data={row.spark} tone={sparkTone(row.spark)} height={28} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Téléphone : cartes compactes */}
            <ul className="divide-y divide-foreground/[0.06] md:hidden">
              {shown.map((row, i) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => open(row)}
                    className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors active:bg-foreground/[0.05]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="num w-6 shrink-0 text-[11px] text-muted-foreground">
                        #{i + 1}
                      </span>
                      <MaterialName row={row} className="min-w-0 flex-1" />
                      <VariationPill v={row.var30} hidden={!canQuotes} />
                    </span>
                    <span className="flex items-center gap-3 pl-9">
                      <span className="num min-w-0 flex-1 text-xs text-muted-foreground">
                        <span className="text-foreground">{formatMoney(row.salePrice)}</span> / m² ·{' '}
                        {formatM2(row.stockM2, 1)} · {formatNumber(row.slabsAvailable)} tr.
                      </span>
                      <span className="block w-16 shrink-0">
                        <Sparkline data={row.spark} tone={sparkTone(row.spark)} height={22} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {filtered.length > VISIBLE_ROWS && (
              <div className="border-t border-foreground/[0.06] p-2 text-center">
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  {expanded ? 'Réduire' : `Voir tout (${formatNumber(filtered.length)})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  align = 'left',
  title,
}: {
  label: string;
  k: SortKey;
  sort: SortState;
  onSort: (k: SortKey) => void;
  align?: 'left' | 'right';
  title?: string;
}) {
  const active = sort.key === k;
  const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ChevronUp : ChevronDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-3 font-medium', align === 'right' && 'text-right')}
    >
      <button
        type="button"
        title={title}
        onClick={() => onSort(k)}
        className={cn(
          'inline-flex items-center gap-1 transition-colors hover:text-foreground',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon className="h-3 w-3 opacity-70" aria-hidden />
      </button>
    </th>
  );
}

function MaterialName({ row, className }: { row: MaterialRow; className?: string }) {
  const sw = stoneSwatch(row.color, row.family);
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-foreground/10"
        style={{ background: sw.background, color: sw.color }}
        aria-hidden
      >
        {row.name.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 truncate">
        <span className="font-medium text-foreground">{row.name}</span>
        <span className="ml-1.5 text-xs text-muted-foreground">{row.code}</span>
      </span>
    </span>
  );
}

function VariationPill({ v, hidden }: { v: Variation; hidden?: boolean }) {
  const base =
    'num inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium';
  if (hidden || v.kind === 'none')
    return <span className={cn(base, 'bg-foreground/[0.06] text-muted-foreground')}>—</span>;
  if (v.kind === 'new')
    return <span className={cn(base, 'bg-success/15 text-success')}>Nouveau</span>;
  const up = v.value >= 0;
  return (
    <span className={cn(base, up ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger')}>
      {formatPercent(v.value, 1, true)}
    </span>
  );
}

function sparkTone(series: number[]): 'success' | 'danger' | 'info' {
  if (!series.some((v) => v > 0)) return 'info';
  return series[series.length - 1]! >= series[0]! ? 'success' : 'danger';
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Chargement de l'aperçu des matières" className="flex flex-col">
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 border-b border-foreground/[0.05] px-4 py-3 last:border-0"
          style={{ opacity: 1 - i * 0.12 }}
        >
          <Skeleton className="h-3 w-6" />
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-3 w-32" />
          <Skeleton className="ml-auto hidden h-3 w-20 md:block" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="hidden h-4 w-12 md:block" />
          <Skeleton className="hidden h-6 w-24 md:block" />
        </div>
      ))}
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
