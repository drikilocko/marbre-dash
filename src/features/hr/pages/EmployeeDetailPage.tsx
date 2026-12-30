import { ArrowLeft, Phone, Plane, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEntity } from '@/data/hooks';
import { CONTRACT_TYPE_LABELS } from '@/domain';
import {
  AttendanceTab,
  DocumentsTab,
  LeavesTab,
  PayrollTab,
  SafetyTab,
} from '../components/employee/ActivityTabs';
import { ContractTab, IdentityTab, PositionTab } from '../components/employee/IdentityTabs';
import { SkillsTab } from '../components/employee/SkillsTab';
import { LeaveRequestDialog } from '../components/LeaveRequestDialog';
import { useHrAccess, useHrLookups } from '../hooks/useHr';
import { EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUS_TONE, fullName } from '../lib/labels';

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const access = useHrAccess();
  const lk = useHrLookups();
  const q = useEntity('employees', id);
  const [leaveOpen, setLeaveOpen] = useState(false);

  if (q.isPending)
    return (
      <Card>
        <LoadingState rows={8} />
      </Card>
    );
  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Card>
    );
  const e = q.data;
  if (!e)
    return (
      <Card>
        <EmptyState
          icon={UserRound}
          title="Employé introuvable"
          description="Ce dossier a peut-être été supprimé."
          action={
            <Button variant="outline" onClick={() => navigate('/rh/employes')}>
              <ArrowLeft /> Retour à l’annuaire
            </Button>
          }
        />
      </Card>
    );

  const tabs = [
    { id: 'identite', label: 'Identité', show: true, node: <IdentityTab employee={e} /> },
    { id: 'poste', label: 'Poste', show: true, node: <PositionTab employee={e} /> },
    { id: 'contrat', label: 'Contrat', show: true, node: <ContractTab employee={e} /> },
    { id: 'documents', label: 'Documents', show: true, node: <DocumentsTab employee={e} /> },
    {
      id: 'presences',
      label: 'Présences',
      show: access.viewAttendance,
      node: <AttendanceTab employee={e} />,
    },
    { id: 'conges', label: 'Congés', show: access.viewLeaves, node: <LeavesTab employee={e} /> },
    // Paie : jamais affichée sans hr.payroll.view (Secrétaire exclue).
    { id: 'paie', label: 'Paie', show: access.viewPayroll, node: <PayrollTab employee={e} /> },
    {
      id: 'securite',
      label: 'Sécurité',
      show: access.viewSafety,
      node: <SafetyTab employee={e} />,
    },
    { id: 'competences', label: 'Compétences', show: true, node: <SkillsTab employee={e} /> },
  ].filter((t) => t.show);
  const current = tabs.some((t) => t.id === params.get('onglet'))
    ? params.get('onglet')!
    : 'identite';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={fullName(e)}
        description={`${lk.positionTitle(e.position_id)} · ${lk.departmentName(e.department_id)}`}
        primaryAction={{
          label: 'Demander un congé',
          icon: Plane,
          onClick: () => setLeaveOpen(true),
          permission: 'hr.leaves.create',
        }}
        actions={
          <Button variant="ghost" onClick={() => navigate('/rh/employes')}>
            <ArrowLeft /> Annuaire
          </Button>
        }
      />
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <Avatar name={fullName(e)} src={e.photo_url} className="h-20 w-20 text-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-xl font-semibold">{fullName(e)}</span>
            <Badge tone={EMPLOYEE_STATUS_TONE[e.status]}>{EMPLOYEE_STATUS_LABELS[e.status]}</Badge>
            <Badge tone="gold">{CONTRACT_TYPE_LABELS[e.contract_type]}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Matricule {e.matricule} · responsable : {lk.name(e.manager_id)}
          </p>
        </div>
        <Button variant="outline" asChild>
          <a href={`tel:${e.phone.replace(/\s/g, '')}`}>
            <Phone /> Appeler
          </a>
        </Button>
      </Card>

      <Tabs value={current} onValueChange={(v) => setParams({ onglet: v }, { replace: true })}>
        <TabsList className="w-full justify-start md:w-auto">
          {tabs.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            {t.node}
          </TabsContent>
        ))}
      </Tabs>
      <LeaveRequestDialog open={leaveOpen} onOpenChange={setLeaveOpen} employeeId={e.id} />
    </div>
  );
}
