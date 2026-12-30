import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { exportToExcel } from '@/lib/export';
import { formatNumber } from '@/lib/format';
import { normalizeText } from '@/data/shared';
import { EmptyState, ErrorState, LoadingState } from './States';
import { notify } from './Toaster';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Alignement (montants à droite). */
    align?: 'left' | 'right' | 'center';
    /** Rôle dans la vue « cartes » sur téléphone. */
    mobile?: 'primary' | 'secondary' | 'trailing' | 'hidden';
    /** Valeur exportée dans Excel (sinon la valeur brute de la cellule). */
    exportValue?: (row: TData) => string | number | boolean | null | undefined;
    /** Libellé texte (si `header` est un composant) pour l'export et le menu des colonnes. */
    label?: string;
    className?: string;
  }
}

export interface DataTableProps<T> {
  data: T[] | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  /** Recherche rapide côté client (tous les champs texte). */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Nom du fichier Excel ; absent = pas de bouton d'export. */
  exportFileName?: string;
  /** Filtres ou actions à gauche de la barre d'outils. */
  toolbar?: ReactNode;
  emptyState?: ReactNode;
  initialSort?: SortingState;
  pageSize?: number;
  getRowId?: (row: T, index: number) => string;
  className?: string;
}

function columnLabel<T>(col: ColumnDef<T, unknown>): string {
  if (col.meta?.label) return col.meta.label;
  return typeof col.header === 'string' ? col.header : (col.id ?? '');
}

/**
 * Tableau générique : tri, recherche, colonnes masquables, pagination, export Excel,
 * et vue en cartes sous 768 px (simplicité téléphone).
 */
export function DataTable<T>({
  data,
  columns,
  loading,
  error,
  onRetry,
  onRowClick,
  searchable = true,
  searchPlaceholder = 'Rechercher…',
  exportFileName,
  toolbar,
  emptyState,
  initialSort = [],
  pageSize = 25,
  getRowId,
  className,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSort);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const rows = useMemo(() => data ?? [], [data]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter, columnVisibility },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: (row, columnId, value: string) =>
      normalizeText(row.getValue(columnId)).includes(normalizeText(value)),
    initialState: { pagination: { pageSize } },
    getRowId,
  });

  const leafColumns = table.getAllLeafColumns();
  const visible = table.getVisibleLeafColumns();
  const mobileRole = (index: number, role?: string) =>
    role ??
    (index === 0
      ? 'primary'
      : index === 1
        ? 'secondary'
        : index === visible.length - 1
          ? 'trailing'
          : 'hidden');

  const doExport = async () => {
    if (!exportFileName) return;
    try {
      const exportCols = leafColumns
        .filter((c) => c.getIsVisible() && c.id !== 'actions' && c.id !== 'select')
        .map((c) => ({
          header: columnLabel(c.columnDef as ColumnDef<T, unknown>),
          value: (r: T) => {
            const meta = c.columnDef.meta;
            if (meta?.exportValue) return meta.exportValue(r);
            const accessorFn = (c.columnDef as { accessorFn?: (row: T, i: number) => unknown })
              .accessorFn;
            const v = accessorFn ? accessorFn(r, 0) : undefined;
            return v === null || v === undefined || typeof v === 'object'
              ? ''
              : (v as string | number | boolean);
          },
        }));
      const filtered = table.getFilteredRowModel().rows.map((r) => r.original);
      await exportToExcel(filtered, exportCols, exportFileName);
      notify.success('Export Excel prêt', `${formatNumber(filtered.length)} ligne(s) exportée(s).`);
    } catch (e) {
      notify.error(e, "Échec de l'export");
    }
  };

  const total = table.getFilteredRowModel().rows.length;
  const pageRows = table.getRowModel().rows;
  const { pageIndex } = table.getState().pagination;

  return (
    <Card className={cn('overflow-hidden', className)}>
      {/* Barre d'outils */}
      <div className="flex flex-col gap-2 border-b border-border p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {searchable && (
            <div className="relative w-full md:max-w-xs">
              <Input
                icon={Search}
                value={globalFilter}
                onChange={(e) => {
                  setGlobalFilter(e.target.value);
                  table.setPageIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
            </div>
          )}
          {toolbar}
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="hidden md:inline-flex">
                <Columns3 /> Colonnes
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Colonnes affichées</DropdownMenuLabel>
              {leafColumns
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <label
                    key={c.id}
                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2.5 text-sm hover:bg-accent"
                  >
                    <Checkbox
                      checked={c.getIsVisible()}
                      onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
                    />
                    {columnLabel(c.columnDef as ColumnDef<T, unknown>)}
                  </label>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {exportFileName && (
            <Button variant="outline" size="sm" onClick={() => void doExport()} disabled={!total}>
              <Download /> Excel
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : total === 0 ? (
        (emptyState ?? (
          <EmptyState
            title={globalFilter ? 'Aucun résultat' : 'Aucune donnée'}
            description={globalFilter ? `Rien ne correspond à « ${globalFilter} ».` : undefined}
          />
        ))
      ) : (
        <>
          {/* Bureau : tableau */}
          <div className="scrollbar-thin hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="border-b border-border">
                    {hg.headers.map((h) => {
                      const sorted = h.column.getIsSorted();
                      const align = h.column.columnDef.meta?.align;
                      return (
                        <th
                          key={h.id}
                          scope="col"
                          className={cn(
                            'h-11 whitespace-nowrap px-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground',
                            align === 'right' && 'text-right',
                            align === 'center' && 'text-center',
                          )}
                          aria-sort={
                            sorted === 'asc'
                              ? 'ascending'
                              : sorted === 'desc'
                                ? 'descending'
                                : undefined
                          }
                        >
                          {h.isPlaceholder ? null : h.column.getCanSort() ? (
                            <button
                              type="button"
                              onClick={h.column.getToggleSortingHandler()}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-sm hover:text-foreground',
                                align === 'right' && 'flex-row-reverse',
                              )}
                            >
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {sorted === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5" />
                              ) : sorted === 'desc' ? (
                                <ArrowDown className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                              )}
                            </button>
                          ) : (
                            flexRender(h.column.columnDef.header, h.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      'border-b border-border/60 transition-colors last:border-0 hover:bg-accent/40',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'h-12 px-3 align-middle',
                            meta?.align === 'right' && 'num text-right',
                            meta?.align === 'center' && 'text-center',
                            meta?.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Téléphone : cartes */}
          <ul className="divide-y divide-border/60 md:hidden">
            {pageRows.map((row) => {
              const cells = row.getVisibleCells();
              const byRole = (role: string) =>
                cells.filter((c, i) => mobileRole(i, c.column.columnDef.meta?.mobile) === role);
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={!onRowClick}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left disabled:cursor-default"
                  >
                    <div className="min-w-0 flex-1">
                      {byRole('primary').map((c) => (
                        <div key={c.id} className="truncate font-medium">
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </div>
                      ))}
                      {byRole('secondary').map((c) => (
                        <div key={c.id} className="truncate text-sm text-muted-foreground">
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </div>
                      ))}
                    </div>
                    <div className="num shrink-0 text-right text-sm">
                      {byRole('trailing').map((c) => (
                        <div key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</div>
                      ))}
                    </div>
                    {onRowClick && (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Pagination */}
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-sm text-muted-foreground">
            <span className="num">
              {formatNumber(pageIndex * table.getState().pagination.pageSize + 1)}–
              {formatNumber(
                Math.min((pageIndex + 1) * table.getState().pagination.pageSize, total),
              )}{' '}
              sur {formatNumber(total)}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                aria-label="Page précédente"
              >
                <ChevronLeft />
              </Button>
              <span className="num px-1">
                {pageIndex + 1} / {Math.max(1, table.getPageCount())}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                aria-label="Page suivante"
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
