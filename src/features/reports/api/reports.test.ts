import { REPORTS, reportTotals, type Datasets, type ReportContext } from './reports';

const ctx: ReportContext = {
  clientName: (id) => `Client ${id}`,
  materialName: (id) => `Matière ${id}`,
  employeeName: (id) => `Employé ${id}`,
  projectLabel: (id) => `Projet ${id}`,
  today: '2026-12-29',
};
const empty: Datasets = { invoices: [], payments: [], projects: [], quotes: [], quote_lines: [], attendances: [], time_entries: [], expenses: [] };
const range = { from: '2026-12-01', to: '2026-12-31' };
const report = (id: string) => REPORTS.find((r) => r.id === id)!;

describe('bibliothèque de rapports', () => {
  it('a des identifiants uniques et des colonnes de total cohérentes', () => {
    expect(new Set(REPORTS.map((r) => r.id)).size).toBe(REPORTS.length);
    for (const r of REPORTS) expect(r.build(empty, { range }, ctx)).toEqual([]);
  });

  it('classe les créances par tranche de retard', () => {
    const inv = (number: string, due_date: string, total: number, amount_paid = 0) =>
      ({ number, due_date, total, amount_paid, status: 'emise', type: 'finale', client_id: 'a' }) as unknown as Datasets['invoices'][number];
    const rows = report('creances').build(
      { ...empty, invoices: [inv('F1', '2027-01-10', 100), inv('F2', '2026-12-09', 200, 50), inv('F3', '2026-08-01', 300), inv('F4', '2026-12-01', 100, 100)] },
      { range },
      ctx,
    );
    expect(rows.map((r) => [r.number, r.bucket, r.reste])).toEqual([
      ['F3', '> 90 j', 300],
      ['F2', '1–30 j', 150],
      ['F1', 'Non échu', 100],
    ]);
    expect(reportTotals(report('creances').columns, rows)).toEqual({ reste: 550 });
  });
});
