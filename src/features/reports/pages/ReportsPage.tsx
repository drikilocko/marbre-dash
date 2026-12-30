import type { ColumnDef } from '@tanstack/react-table';
import { ChartColumn, Lock, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/auth';
import { DataTable, EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useList } from '@/data/hooks';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, todayIso } from '@/lib/format';
import { periodRange } from '@/lib/period';
import { useUiStore } from '@/stores/ui';
import { REPORTS, reportTotals, type ReportDef, type ReportRow } from '../api/reports';
import { formatCell, isNumericKind } from '../components/format';
import { NativeSelect } from '../components/NativeSelect';
import { PrintArea } from '../components/PrintArea';
import { useReportContext, useReportData } from '../hooks/useReportData';

export default function ReportsPage() {
  const { can } = usePermissions();
  const [params, setParams] = useSearchParams();
  const period = useUiStore((s) => s.period);
  const initial = periodRange(period).current;
  const today = todayIso();
  const available = REPORTS.filter((r) => can(r.permission));
  const reportId = params.get('rapport') ?? available[0]?.id ?? '';
  const report = available.find((r) => r.id === reportId) ?? available[0];
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to > today ? today : initial.to);
  const [clientId, setClientId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const ctx = useReportContext(today);
  const { data, loading, error, refetch } = useReportData(report?.needs ?? []);
  const company = useList('settings', { where: { key: 'company' } }, { enabled: can('system.settings.view') });
  const companyName = (company.data?.[0]?.value as { name?: string } | undefined)?.name ?? 'Artech Marbrerie';

  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('rapport', id);
    setParams(next, { replace: true });
  };

  const rows = useMemo<ReportRow[]>(
    () => (report ? report.build(data, { range: { from, to }, clientId: clientId || null, materialId: materialId || null, employeeId: employeeId || null }, ctx) : []),
    [report, data, from, to, clientId, materialId, employeeId, ctx],
  );
  const totals = useMemo(() => (report ? reportTotals(report.columns, rows) : {}), [report, rows]);

  const columns = useMemo<ColumnDef<ReportRow>[]>(
    () =>
      (report?.columns ?? []).map((c, i) => ({
        id: c.key,
        header: c.header,
        accessorFn: (r: ReportRow) => r[c.key],
        cell: (info) => formatCell(info.getValue() as string | number | null, c.kind),
        meta: {
          align: isNumericKind(c.kind) ? 'right' : undefined,
          label: c.header,
          mobile: i === 0 ? 'primary' : i === 1 ? 'secondary' : i === (report?.columns.length ?? 0) - 1 ? 'trailing' : 'hidden',
          exportValue: (r: ReportRow) => r[c.key],
        },
      })),
    [report],
  );

  if (!report)
    return (
      <EmptyState icon={Lock} title="Aucun rapport disponible" description="Votre rôle ne donne accès à aucun rapport." />
    );

  const filterLabel = [
    report.filters.includes('client') && clientId ? `Client : ${ctx.clientName(clientId)}` : null,
    report.filters.includes('material') && materialId ? `Matière : ${ctx.materialName(materialId)}` : null,
    report.filters.includes('employee') && employeeId ? `Employé : ${ctx.employeeName(employeeId)}` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rapports"
        description="Bibliothèque de rapports filtrables, export Excel et impression."
        icon={ChartColumn}
        primaryAction={{ label: 'Imprimer', icon: Printer, onClick: () => window.print(), permission: 'reports.view' }}
      />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Rapports disponibles" className="hidden lg:block">
          <ul className="flex flex-col gap-1">
            {available.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => select(r.id)}
                  aria-current={r.id === report.id ? 'page' : undefined}
                  className={cn(
                    'flex min-h-14 w-full items-start gap-3 rounded-control px-3 py-2 text-left transition-colors hover:bg-accent/50',
                    r.id === report.id && 'bg-primary/10 text-primary-ink',
                  )}
                >
                  <r.icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="block text-sm font-medium">{r.title}</span>
                    <span className="block text-xs text-muted-foreground">{r.description}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
            <FormField label="Rapport" className="lg:hidden sm:col-span-2">
              <NativeSelect value={report.id} onChange={(e) => select(e.target.value)} options={available.map((r) => ({ value: r.id, label: r.title }))} />
            </FormField>
            {report.id !== 'creances' && (
              <>
                <FormField label="Du">
                  <Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
                </FormField>
                <FormField label="Au">
                  <Input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
                </FormField>
              </>
            )}
            {report.filters.includes('client') && (
              <FormField label="Client">
                <NativeSelect value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Tous les clients" options={ctx.clients} />
              </FormField>
            )}
            {report.filters.includes('material') && (
              <FormField label="Matière">
                <NativeSelect value={materialId} onChange={(e) => setMaterialId(e.target.value)} placeholder="Toutes les matières" options={ctx.materials} />
              </FormField>
            )}
            {report.filters.includes('employee') && (
              <FormField label="Employé">
                <NativeSelect value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="Tous les employés" options={ctx.employees} />
              </FormField>
            )}
          </Card>

          {error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : (
            <DataTable
              key={report.id}
              data={rows}
              columns={columns}
              loading={loading}
              exportFileName={`rapport_${report.id}`}
              pageSize={50}
              emptyState={<EmptyState icon={report.icon} title="Aucune donnée" description="Élargissez la période ou retirez un filtre." />}
            />
          )}
          {rows.length > 0 && Object.keys(totals).length > 0 && (
            <Card className="flex flex-wrap gap-x-8 gap-y-2 p-4 text-sm">
              <span className="font-semibold">Totaux</span>
              {report.columns
                .filter((c) => c.total)
                .map((c) => (
                  <span key={c.key}>
                    <span className="text-muted-foreground">{c.header} : </span>
                    <span className="num font-semibold">{formatCell(totals[c.key], c.kind)}</span>
                  </span>
                ))}
            </Card>
          )}
        </div>
      </div>

      <PrintArea>
        <PrintedReport report={report} rows={rows} totals={totals} companyName={companyName} subtitle={[report.id === 'creances' ? `Au ${formatDate(today)}` : `Du ${formatDate(from)} au ${formatDate(to)}`, ...filterLabel].join(' · ')} />
      </PrintArea>
    </div>
  );
}

function PrintedReport({ report, rows, totals, companyName, subtitle }: { report: ReportDef; rows: ReportRow[]; totals: ReportRow; companyName: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-end justify-between border-b-2 border-primary pb-2">
        <div>
          <p className="font-display text-lg font-semibold">{companyName}</p>
          <p className="text-base font-semibold">{report.title}</p>
          <p className="text-muted-foreground">{subtitle}</p>
        </div>
        <p className="text-muted-foreground">Édité le {formatDateTime(new Date())}</p>
      </header>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {report.columns.map((c) => (
              <th key={c.key} className={cn('border-b border-border py-1 text-left font-semibold', isNumericKind(c.kind) && 'text-right')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border/60">
              {report.columns.map((c) => (
                <td key={c.key} className={cn('py-1', isNumericKind(c.kind) && 'num text-right')}>
                  {formatCell(r[c.key], c.kind)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {Object.keys(totals).length > 0 && (
          <tfoot>
            <tr className="font-semibold">
              {report.columns.map((c, i) => (
                <td key={c.key} className={cn('pt-2', isNumericKind(c.kind) && 'num text-right')}>
                  {i === 0 ? 'Total' : c.key in totals ? formatCell(totals[c.key], c.kind) : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
