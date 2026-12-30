/**
 * Export Excel via SheetJS (chargé à la demande pour alléger le démarrage).
 */
export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

export async function exportToExcel<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  fileName: string,
  sheetName = 'Données',
): Promise<void> {
  const XLSX = await import('xlsx');
  const data = rows.map((r) =>
    Object.fromEntries(columns.map((c) => [c.header, c.value(r) ?? ''])),
  );
  const ws = XLSX.utils.json_to_sheet(data, { header: columns.map((c) => c.header) });
  ws['!cols'] = columns.map((c) => ({ wch: Math.max(12, c.header.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${fileName}_${stamp}.xlsx`);
}
