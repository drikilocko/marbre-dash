import {
  Clock,
  CreditCard,
  FileText,
  Gem,
  HandCoins,
  Hourglass,
  TrendingUp,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PROJECT_TYPE_LABELS,
  type Attendance,
  type Expense,
  type Invoice,
  type Payment,
  type Project,
  type Quote,
  type QuoteLine,
  type TimeEntry,
} from '@/domain';
import type { DateRange } from '@/lib/period';

/**
 * Bibliothèque de rapports : chaque rapport déclare ses filtres, ses données, ses droits
 * et produit des lignes tabulaires (exportables en Excel, imprimables).
 */

export interface Datasets {
  invoices: Invoice[];
  payments: Payment[];
  projects: Project[];
  quotes: Quote[];
  quote_lines: QuoteLine[];
  attendances: Attendance[];
  time_entries: TimeEntry[];
  expenses: Expense[];
}
export type DatasetKey = keyof Datasets;

export type FilterKey = 'client' | 'material' | 'employee';
export interface ReportFilters {
  range: DateRange;
  clientId?: string | null;
  materialId?: string | null;
  employeeId?: string | null;
}

export interface ReportContext {
  clientName: (id: string | null | undefined) => string;
  materialName: (id: string | null | undefined) => string;
  employeeName: (id: string | null | undefined) => string;
  projectLabel: (id: string | null | undefined) => string;
  today: string;
}

export type ColumnKind = 'text' | 'money' | 'date' | 'number' | 'm2' | 'percent' | 'hours';
export interface ReportColumn {
  key: string;
  header: string;
  kind?: ColumnKind;
  /** Additionnée dans la ligne de total. */
  total?: boolean;
}
export type ReportRow = Record<string, string | number | null>;

export interface ReportDef {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Toutes requises. */
  permission: string[];
  filters: FilterKey[];
  needs: DatasetKey[];
  columns: ReportColumn[];
  build: (d: Datasets, f: ReportFilters, ctx: ReportContext) => ReportRow[];
}

const inRange = (d: string | null | undefined, r: DateRange) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
const daysLate = (due: string, today: string) =>
  Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86_400_000));
const bucket = (d: number) => (d === 0 ? 'Non échu' : d <= 30 ? '1–30 j' : d <= 60 ? '31–60 j' : d <= 90 ? '61–90 j' : '> 90 j');

export const REPORTS: ReportDef[] = [
  {
    id: 'ventes',
    title: 'Ventes facturées',
    description: 'Factures émises sur la période, avec TVA et reste à payer.',
    icon: FileText,
    permission: ['invoices.view'],
    filters: ['client'],
    needs: ['invoices'],
    columns: [
      { key: 'number', header: 'N° facture' },
      { key: 'date', header: 'Date', kind: 'date' },
      { key: 'client', header: 'Client' },
      { key: 'status', header: 'Statut' },
      { key: 'ht', header: 'HT', kind: 'money', total: true },
      { key: 'tva', header: 'TVA', kind: 'money', total: true },
      { key: 'ttc', header: 'TTC', kind: 'money', total: true },
      { key: 'reste', header: 'Reste dû', kind: 'money', total: true },
    ],
    build: (d, f, ctx) =>
      d.invoices
        .filter((i) => i.status !== 'brouillon' && inRange(i.issue_date, f.range) && (!f.clientId || i.client_id === f.clientId))
        .sort((a, b) => a.issue_date.localeCompare(b.issue_date))
        .map((i) => {
          const sign = i.type === 'avoir' ? -1 : 1;
          return {
            number: i.number,
            date: i.issue_date,
            client: ctx.clientName(i.client_id),
            status: INVOICE_STATUS_LABELS[i.status],
            ht: sign * Math.abs(i.subtotal),
            tva: sign * Math.abs(i.tax_amount),
            ttc: sign * Math.abs(i.total),
            reste: i.status === 'annulee' ? 0 : Math.max(0, i.total - i.amount_paid) * sign,
          };
        }),
  },
  {
    id: 'encaissements',
    title: 'Encaissements',
    description: 'Paiements reçus par mode (espèces, virement, chèque, Mobile Money).',
    icon: HandCoins,
    permission: ['payments.view'],
    filters: ['client'],
    needs: ['payments'],
    columns: [
      { key: 'date', header: 'Date', kind: 'date' },
      { key: 'client', header: 'Client' },
      { key: 'method', header: 'Mode' },
      { key: 'reference', header: 'Référence' },
      { key: 'amount', header: 'Montant', kind: 'money', total: true },
    ],
    build: (d, f, ctx) =>
      d.payments
        .filter((p) => inRange(p.paid_at, f.range) && (!f.clientId || p.client_id === f.clientId))
        .sort((a, b) => a.paid_at.localeCompare(b.paid_at))
        .map((p) => ({ date: p.paid_at, client: ctx.clientName(p.client_id), method: PAYMENT_METHOD_LABELS[p.method], reference: p.reference, amount: p.amount })),
  },
  {
    id: 'creances',
    title: 'Créances clients (balance âgée)',
    description: 'Factures non soldées à la date du jour, par ancienneté de retard.',
    icon: Hourglass,
    permission: ['invoices.view'],
    filters: ['client'],
    needs: ['invoices'],
    columns: [
      { key: 'client', header: 'Client' },
      { key: 'number', header: 'N° facture' },
      { key: 'due', header: 'Échéance', kind: 'date' },
      { key: 'late', header: 'Jours de retard', kind: 'number' },
      { key: 'bucket', header: 'Tranche' },
      { key: 'reste', header: 'Reste dû', kind: 'money', total: true },
    ],
    build: (d, f, ctx) =>
      d.invoices
        .filter((i) => ['emise', 'partiellement_payee', 'en_retard'].includes(i.status) && i.type !== 'avoir' && i.total > i.amount_paid && (!f.clientId || i.client_id === f.clientId))
        .map((i) => {
          const late = daysLate(i.due_date, ctx.today);
          return { client: ctx.clientName(i.client_id), number: i.number, due: i.due_date, late, bucket: bucket(late), reste: i.total - i.amount_paid };
        })
        .sort((a, b) => b.late - a.late),
  },
  {
    id: 'rentabilite',
    title: 'Rentabilité des projets',
    description: 'Prix de vente face aux coûts réels (matière, main-d’œuvre, sous-traitance, transport).',
    icon: TrendingUp,
    permission: ['projects.view', 'costs.view'],
    filters: ['client'],
    needs: ['projects'],
    columns: [
      { key: 'code', header: 'Projet' },
      { key: 'name', header: 'Désignation' },
      { key: 'client', header: 'Client' },
      { key: 'type', header: 'Type' },
      { key: 'vente', header: 'Vente HT', kind: 'money', total: true },
      { key: 'cout', header: 'Coût', kind: 'money', total: true },
      { key: 'marge', header: 'Marge', kind: 'money', total: true },
      { key: 'taux', header: 'Taux', kind: 'percent' },
    ],
    build: (d, f, ctx) =>
      d.projects
        .filter((p) => p.status !== 'annule' && inRange(p.planned_start, f.range) && (!f.clientId || p.client_id === f.clientId))
        .map((p) => {
          const cout = p.material_cost + p.labor_cost + p.subcontract_cost + p.transport_cost;
          return {
            code: p.code,
            name: p.name,
            client: ctx.clientName(p.client_id),
            type: PROJECT_TYPE_LABELS[p.type],
            vente: p.sale_amount,
            cout,
            marge: p.sale_amount - cout,
            taux: p.sale_amount > 0 ? ((p.sale_amount - cout) / p.sale_amount) * 100 : null,
          };
        })
        .sort((a, b) => (a.taux ?? 0) - (b.taux ?? 0)),
  },
  {
    id: 'matiere',
    title: 'Ventes par matière',
    description: 'Surfaces et montants vendus par matière (devis acceptés).',
    icon: Gem,
    permission: ['quotes.view'],
    filters: ['material', 'client'],
    needs: ['quotes', 'quote_lines'],
    columns: [
      { key: 'material', header: 'Matière' },
      { key: 'lines', header: 'Lignes', kind: 'number', total: true },
      { key: 'm2', header: 'Surface', kind: 'm2', total: true },
      { key: 'amount', header: 'Montant HT', kind: 'money', total: true },
    ],
    build: (d, f, ctx) => {
      const quotes = new Set(
        d.quotes.filter((q) => q.status === 'accepte' && inRange(q.issue_date, f.range) && (!f.clientId || q.client_id === f.clientId)).map((q) => q.id),
      );
      const map = new Map<string, { lines: number; m2: number; amount: number }>();
      for (const l of d.quote_lines) {
        if (!l.material_id || !quotes.has(l.quote_id) || (f.materialId && l.material_id !== f.materialId)) continue;
        const r = map.get(l.material_id) ?? { lines: 0, m2: 0, amount: 0 };
        r.lines += 1;
        if (l.unit === 'm2') r.m2 += l.quantity;
        r.amount += l.total;
        map.set(l.material_id, r);
      }
      return [...map.entries()]
        .map(([id, r]) => ({ material: ctx.materialName(id), lines: r.lines, m2: Math.round(r.m2 * 100) / 100, amount: r.amount }))
        .sort((a, b) => b.amount - a.amount);
    },
  },
  {
    id: 'presences',
    title: 'Présences par employé',
    description: 'Jours travaillés, retards, absences et heures supplémentaires.',
    icon: UserCheck,
    permission: ['hr.attendance.view'],
    filters: ['employee'],
    needs: ['attendances'],
    columns: [
      { key: 'employee', header: 'Employé' },
      { key: 'present', header: 'Présent', kind: 'number', total: true },
      { key: 'retard', header: 'Retards', kind: 'number', total: true },
      { key: 'absent', header: 'Absences', kind: 'number', total: true },
      { key: 'conge', header: 'Congés', kind: 'number', total: true },
      { key: 'late_min', header: 'Minutes de retard', kind: 'number', total: true },
      { key: 'overtime', header: 'Heures sup.', kind: 'hours', total: true },
      { key: 'taux', header: 'Absentéisme', kind: 'percent' },
    ],
    build: (d, f, ctx) => {
      const map = new Map<string, { present: number; retard: number; absent: number; conge: number; late: number; ot: number }>();
      for (const a of d.attendances) {
        if (!inRange(a.work_date, f.range) || (f.employeeId && a.employee_id !== f.employeeId)) continue;
        const r = map.get(a.employee_id) ?? { present: 0, retard: 0, absent: 0, conge: 0, late: 0, ot: 0 };
        if (a.status === 'present' || a.status === 'mission') r.present += 1;
        else if (a.status === 'retard') {
          r.present += 1;
          r.retard += 1;
        } else if (a.status === 'absent') r.absent += 1;
        else if (a.status === 'conge') r.conge += 1;
        r.late += a.late_minutes;
        r.ot += a.overtime_minutes;
        map.set(a.employee_id, r);
      }
      return [...map.entries()]
        .map(([id, r]) => ({
          employee: ctx.employeeName(id),
          present: r.present,
          retard: r.retard,
          absent: r.absent,
          conge: r.conge,
          late_min: r.late,
          overtime: Math.round((r.ot / 60) * 10) / 10,
          taux: r.present + r.absent > 0 ? (r.absent / (r.present + r.absent)) * 100 : null,
        }))
        .sort((a, b) => (b.taux ?? 0) - (a.taux ?? 0));
    },
  },
  {
    id: 'heures',
    title: 'Heures pointées par projet',
    description: 'Temps passé par employé et par chantier (pointage atelier et pose).',
    icon: Clock,
    permission: ['production.view'],
    filters: ['employee'],
    needs: ['time_entries'],
    columns: [
      { key: 'employee', header: 'Employé' },
      { key: 'project', header: 'Projet' },
      { key: 'entries', header: 'Pointages', kind: 'number', total: true },
      { key: 'hours', header: 'Heures', kind: 'hours', total: true },
    ],
    build: (d, f, ctx) => {
      const map = new Map<string, { emp: string; proj: string | null; n: number; min: number }>();
      for (const t of d.time_entries) {
        if (!inRange(t.work_date, f.range) || (f.employeeId && t.employee_id !== f.employeeId)) continue;
        const key = `${t.employee_id}|${t.project_id ?? ''}`;
        const r = map.get(key) ?? { emp: t.employee_id, proj: t.project_id, n: 0, min: 0 };
        r.n += 1;
        r.min += t.minutes;
        map.set(key, r);
      }
      return [...map.values()]
        .map((r) => ({ employee: ctx.employeeName(r.emp), project: r.proj ? ctx.projectLabel(r.proj) : 'Hors projet', entries: r.n, hours: Math.round((r.min / 60) * 10) / 10 }))
        .sort((a, b) => b.hours - a.hours);
    },
  },
  {
    id: 'depenses',
    title: 'Dépenses par catégorie',
    description: 'Charges de la période regroupées par nature.',
    icon: CreditCard,
    permission: ['finance.view'],
    filters: [],
    needs: ['expenses'],
    columns: [
      { key: 'category', header: 'Catégorie' },
      { key: 'count', header: 'Nombre', kind: 'number', total: true },
      { key: 'amount', header: 'Montant', kind: 'money', total: true },
      { key: 'share', header: 'Part', kind: 'percent' },
    ],
    build: (d, f) => {
      const map = new Map<Expense['category'], { count: number; amount: number }>();
      for (const e of d.expenses) {
        if (!inRange(e.expense_date, f.range)) continue;
        const r = map.get(e.category) ?? { count: 0, amount: 0 };
        r.count += 1;
        r.amount += e.amount;
        map.set(e.category, r);
      }
      const total = [...map.values()].reduce((s, r) => s + r.amount, 0);
      return [...map.entries()]
        .map(([c, r]) => ({ category: EXPENSE_CATEGORY_LABELS[c], count: r.count, amount: r.amount, share: total ? (r.amount / total) * 100 : null }))
        .sort((a, b) => b.amount - a.amount);
    },
  },
];

/** Ligne de total : somme des colonnes marquées `total`. */
export function reportTotals(columns: ReportColumn[], rows: ReportRow[]): ReportRow {
  const out: ReportRow = {};
  for (const c of columns) {
    if (!c.total) continue;
    const sum = rows.reduce((s, r) => s + (typeof r[c.key] === 'number' ? (r[c.key] as number) : 0), 0);
    out[c.key] = c.kind === 'm2' || c.kind === 'hours' ? Math.round(sum * 100) / 100 : sum;
  }
  return out;
}

