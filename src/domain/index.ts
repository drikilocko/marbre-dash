import type { z } from 'zod';
import * as crm from './crm';
import * as finance from './finance';
import * as hr from './hr';
import * as production from './production';
import * as projects from './projects';
import * as purchases from './purchases';
import * as sales from './sales';
import * as stock from './stock';
import * as system from './system';

export * from './common';
export * from './crm';
export * from './finance';
export * from './hr';
export * from './production';
export * from './projects';
export * from './purchases';
export * from './sales';
export * from './stock';
export * from './system';

/**
 * REGISTRE DES ENTITÉS — source unique de vérité.
 * La clé = nom de la table (SQL, IndexedDB, Repository).
 * Utilisé par : les repositories, le schéma Dexie, scripts/generate-sql.ts (migrations Supabase).
 */
export const entities = {
  // Système
  roles: system.roles,
  permissions: system.permissions,
  users: system.users,
  audit_logs: system.auditLogs,
  settings: system.settings,
  notifications: system.notifications,
  documents: system.documents,
  // CRM
  clients: crm.clients,
  contacts: crm.contacts,
  client_addresses: crm.clientAddresses,
  leads: crm.leads,
  activities: crm.activities,
  // Ventes
  quotes: sales.quotes,
  quote_lines: sales.quoteLines,
  orders: sales.orders,
  invoices: sales.invoices,
  invoice_lines: sales.invoiceLines,
  payments: sales.payments,
  credit_notes: sales.creditNotes,
  // Projets & chantiers
  projects: projects.projects,
  project_tasks: projects.projectTasks,
  installations: projects.installations,
  after_sales_tickets: projects.afterSalesTickets,
  // Stock
  materials: stock.materials,
  warehouses_locations: stock.warehousesLocations,
  blocks: stock.blocks,
  slabs: stock.slabs,
  offcuts: stock.offcuts,
  consumables: stock.consumables,
  stock_movements: stock.stockMovements,
  // Achats
  suppliers: purchases.suppliers,
  purchase_orders: purchases.purchaseOrders,
  po_lines: purchases.poLines,
  receptions: purchases.receptions,
  supplier_invoices: purchases.supplierInvoices,
  // Production
  work_orders: production.workOrders,
  operations: production.operations,
  machines: production.machines,
  maintenance: production.maintenance,
  time_entries: production.timeEntries,
  non_conformities: production.nonConformities,
  // RH
  departments: hr.departments,
  positions: hr.positions,
  employees: hr.employees,
  contracts: hr.contracts,
  attendances: hr.attendances,
  leaves: hr.leaves,
  leave_balances: hr.leaveBalances,
  payroll_runs: hr.payrollRuns,
  payslips: hr.payslips,
  payslip_items: hr.payslipItems,
  advances_loans: hr.advancesLoans,
  ppe_issues: hr.ppeIssues,
  trainings: hr.trainings,
  medical_visits: hr.medicalVisits,
  incidents: hr.incidents,
  evaluations: hr.evaluations,
  // Finances
  cash_accounts: finance.cashAccounts,
  transactions: finance.transactions,
  expenses: finance.expenses,
} as const;

export type Entities = typeof entities;
export type EntityName = keyof Entities;
/** Type complet d'une ligne (avec id, created_at…). */
export type EntityOf<K extends EntityName> = z.infer<Entities[K]['schema']>;
/** Données de création (sans champs techniques ; champs avec défaut optionnels). */
export type InputOf<K extends EntityName> = z.input<Entities[K]['input']>;

export const ENTITY_NAMES = Object.keys(entities) as EntityName[];

/** Champs clés étrangères d'une entité : { champ: tableCible }. */
export function foreignKeysOf(name: EntityName): Record<string, string> {
  const out: Record<string, string> = {};
  const shape = entities[name].input.shape as Record<string, z.ZodTypeAny>;
  for (const [field, type] of Object.entries(shape)) {
    const target = fkTarget(type);
    if (target) out[field] = target;
  }
  return out;
}

/** Lit la cible d'un helper zFk() à travers nullable / optional / default. */
export function fkTarget(type: z.ZodTypeAny): string | null {
  let cur: z.ZodTypeAny | undefined = type;
  while (cur) {
    const desc = cur.description;
    if (desc?.startsWith('fk:')) return desc.slice(3);
    const def = cur._def as { innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny };
    cur = def.innerType ?? def.schema;
  }
  return null;
}

/* ------------------------------ Alias de types ------------------------------ */
export type Role = EntityOf<'roles'>;
export type Permission = EntityOf<'permissions'>;
export type User = EntityOf<'users'>;
export type AuditLog = EntityOf<'audit_logs'>;
export type Setting = EntityOf<'settings'>;
export type Notification = EntityOf<'notifications'>;
export type DocumentFile = EntityOf<'documents'>;
export type Client = EntityOf<'clients'>;
export type Contact = EntityOf<'contacts'>;
export type ClientAddress = EntityOf<'client_addresses'>;
export type Lead = EntityOf<'leads'>;
export type Activity = EntityOf<'activities'>;
export type Quote = EntityOf<'quotes'>;
export type QuoteLine = EntityOf<'quote_lines'>;
export type Order = EntityOf<'orders'>;
export type Invoice = EntityOf<'invoices'>;
export type InvoiceLine = EntityOf<'invoice_lines'>;
export type Payment = EntityOf<'payments'>;
export type CreditNote = EntityOf<'credit_notes'>;
export type Project = EntityOf<'projects'>;
export type ProjectTask = EntityOf<'project_tasks'>;
export type Installation = EntityOf<'installations'>;
export type AfterSalesTicket = EntityOf<'after_sales_tickets'>;
export type Material = EntityOf<'materials'>;
export type WarehouseLocation = EntityOf<'warehouses_locations'>;
export type Block = EntityOf<'blocks'>;
export type Slab = EntityOf<'slabs'>;
export type Offcut = EntityOf<'offcuts'>;
export type Consumable = EntityOf<'consumables'>;
export type StockMovement = EntityOf<'stock_movements'>;
export type Supplier = EntityOf<'suppliers'>;
export type PurchaseOrder = EntityOf<'purchase_orders'>;
export type PoLine = EntityOf<'po_lines'>;
export type Reception = EntityOf<'receptions'>;
export type SupplierInvoice = EntityOf<'supplier_invoices'>;
export type WorkOrder = EntityOf<'work_orders'>;
export type Operation = EntityOf<'operations'>;
export type Machine = EntityOf<'machines'>;
export type Maintenance = EntityOf<'maintenance'>;
export type TimeEntry = EntityOf<'time_entries'>;
export type NonConformity = EntityOf<'non_conformities'>;
export type Department = EntityOf<'departments'>;
export type Position = EntityOf<'positions'>;
export type Employee = EntityOf<'employees'>;
export type Contract = EntityOf<'contracts'>;
export type Attendance = EntityOf<'attendances'>;
export type Leave = EntityOf<'leaves'>;
export type LeaveBalance = EntityOf<'leave_balances'>;
export type PayrollRun = EntityOf<'payroll_runs'>;
export type Payslip = EntityOf<'payslips'>;
export type PayslipItem = EntityOf<'payslip_items'>;
export type AdvanceLoan = EntityOf<'advances_loans'>;
export type PpeIssue = EntityOf<'ppe_issues'>;
export type Training = EntityOf<'trainings'>;
export type MedicalVisit = EntityOf<'medical_visits'>;
export type Incident = EntityOf<'incidents'>;
export type Evaluation = EntityOf<'evaluations'>;
export type CashAccount = EntityOf<'cash_accounts'>;
export type Transaction = EntityOf<'transactions'>;
export type Expense = EntityOf<'expenses'>;
