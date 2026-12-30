import { CalendarClock, FileClock, HardHat, PackageOpen, Plane } from 'lucide-react';
import { UNIT_LABELS } from '@/domain';
import { formatDate, formatM2, formatMoney, formatNumber } from '@/lib/format';
import {
  installationsIn,
  lowStockConsumables,
  lowStockMaterials,
  overdueInvoices,
  pendingLeaves,
  quotesToFollowUp,
} from '../api/kpis';
import type { DashboardData } from '../hooks/useDashboardData';
import { ActionList, type ActionItem } from './ActionList';

const INSTALLATION_STATUS_LABELS = {
  planifiee: 'Planifiée',
  en_cours: 'En cours',
  terminee: 'Terminée',
  reportee: 'Reportée',
} as const;

/** Listes d'action compactes, chacune filtrée par la permission de son module. */
export function DashboardActions({ data }: { data: DashboardData }) {
  const { access, queries: q, today, week } = data;
  const clientName = new Map((q.clients.data ?? []).map((c) => [c.id, c.name]));
  const projectName = new Map((q.projects.data ?? []).map((p) => [p.id, p]));
  const employeeName = new Map(
    (q.employees.data ?? []).map((e) => [e.id, `${e.first_name} ${e.last_name}`]),
  );
  const withClient = (number: string, clientId: string) => {
    const name = clientName.get(clientId);
    return name ? `${number} · ${name}` : number;
  };

  const lists = [];

  if (access.quotes) {
    const rows = quotesToFollowUp(q.quotes.data ?? [], today);
    lists.push(
      <ActionList
        key="quotes"
        icon={FileClock}
        title="Devis à relancer"
        tone="gold"
        loading={q.quotes.isLoading || q.clients.isLoading}
        total={rows.length}
        allPath="/devis"
        emptyText="Aucun devis en attente depuis plus de 7 jours."
        items={rows.slice(0, 5).map<ActionItem>(({ quote, age }) => ({
          id: quote.id,
          to: `/devis/${quote.id}`,
          primary: withClient(quote.number, quote.client_id),
          secondary: `Envoyé le ${formatDate(quote.issue_date)} · il y a ${formatNumber(age)} j`,
          trailing: formatMoney(quote.total, { compact: true }),
        }))}
      />,
    );
  }

  if (access.invoices) {
    const rows = overdueInvoices(q.invoices.data ?? [], today);
    lists.push(
      <ActionList
        key="invoices"
        icon={CalendarClock}
        title="Factures en retard"
        tone="danger"
        loading={q.invoices.isLoading || q.clients.isLoading}
        total={rows.length}
        allPath="/factures"
        emptyText="Aucune facture échue : bravo !"
        items={rows.slice(0, 5).map<ActionItem>(({ invoice, daysLate, due }) => ({
          id: invoice.id,
          to: `/factures/${invoice.id}`,
          primary: withClient(invoice.number, invoice.client_id),
          secondary: `Échue le ${formatDate(invoice.due_date)} · ${formatNumber(daysLate)} j de retard`,
          trailing: formatMoney(due, { compact: true }),
          tone: 'danger',
        }))}
      />,
    );
  }

  if (access.projects) {
    const rows = installationsIn(q.installations.data ?? [], week);
    lists.push(
      <ActionList
        key="installations"
        icon={HardHat}
        title="Chantiers de la semaine"
        tone="info"
        loading={q.installations.isLoading || q.projects.isLoading}
        total={rows.length}
        allPath="/planning"
        emptyText="Aucune pose programmée cette semaine."
        items={rows.slice(0, 5).map<ActionItem>((i) => {
          const project = projectName.get(i.project_id);
          return {
            id: i.id,
            to: `/projets/${i.project_id}`,
            primary: project?.name ?? 'Projet',
            secondary: [
              formatDate(i.scheduled_date, 'dayMonth'),
              i.start_time?.slice(0, 5),
              project?.city,
            ]
              .filter(Boolean)
              .join(' · '),
            trailing: INSTALLATION_STATUS_LABELS[i.status],
            tone: i.status === 'en_cours' ? 'warning' : 'muted',
          };
        })}
      />,
    );
  }

  if (access.stock) {
    const consumables = lowStockConsumables(q.consumables.data ?? []);
    const materials = lowStockMaterials(q.materials.data ?? [], q.slabs.data ?? []);
    const items: ActionItem[] = [
      ...materials.map<ActionItem>(({ material, available }) => ({
        id: material.id,
        to: '/stock/matieres',
        primary: material.name,
        secondary: `Matière · minimum ${formatM2(material.min_stock_m2, 0)}`,
        trailing: formatM2(available, 1),
        tone: 'danger',
      })),
      ...consumables.map<ActionItem>((c) => ({
        id: c.id,
        to: '/stock/consommables',
        primary: c.name,
        secondary: `Seuil ${formatNumber(c.alert_threshold)} ${UNIT_LABELS[c.unit]}`,
        trailing: `${formatNumber(c.quantity)} ${UNIT_LABELS[c.unit]}`,
        tone: c.quantity <= 0 ? 'danger' : 'warning',
      })),
    ];
    lists.push(
      <ActionList
        key="stock"
        icon={PackageOpen}
        title="Stock bas"
        tone="warning"
        loading={q.consumables.isLoading || q.materials.isLoading || q.slabs.isLoading}
        total={items.length}
        allPath={materials.length ? '/stock/matieres' : '/stock/consommables'}
        emptyText="Tout le stock est au-dessus des seuils."
        items={items.slice(0, 5)}
      />,
    );
  }

  if (access.leaves) {
    const rows = pendingLeaves(q.leaves.data ?? []);
    lists.push(
      <ActionList
        key="leaves"
        icon={Plane}
        title="Congés à valider"
        tone="info"
        loading={q.leaves.isLoading || q.employees.isLoading}
        total={rows.length}
        allPath="/rh/conges"
        emptyText="Aucune demande de congé en attente."
        items={rows.slice(0, 5).map<ActionItem>((l) => ({
          id: l.id,
          to: '/rh/conges',
          primary: employeeName.get(l.employee_id) ?? 'Employé',
          secondary: `Du ${formatDate(l.start_date, 'dayMonth')} au ${formatDate(l.end_date, 'dayMonth')}`,
          trailing: `${formatNumber(l.days, l.days % 1 ? 1 : 0)} j`,
          tone: 'muted',
        }))}
      />,
    );
  }

  return <>{lists}</>;
}
