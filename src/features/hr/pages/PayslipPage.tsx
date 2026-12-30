import { ArrowLeft, FileText, Printer } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useEntity, useList } from '@/data/hooks';
import { formatDate } from '@/lib/format';
import { PayslipDocument } from '../components/PayslipDocument';
import { PrintPortal, useCompany } from '../components/Print';
import { useHrAccess, useHrLookups } from '../hooks/useHr';
import { fullName } from '../lib/labels';

export default function PayslipPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const access = useHrAccess();
  const lk = useHrLookups();
  const company = useCompany();
  const slip = useEntity('payslips', id);
  const run = useEntity('payroll_runs', slip.data?.payroll_run_id);
  const items = useList(
    'payslip_items',
    { where: { payslip_id: id ?? '' } },
    { enabled: Boolean(id) },
  );
  const contracts = useList(
    'contracts',
    { where: { employee_id: slip.data?.employee_id ?? '', status: 'actif' } },
    { enabled: Boolean(slip.data) && access.viewSalary },
  );

  if (slip.isPending || (slip.data && (run.isPending || items.isPending)))
    return (
      <Card>
        <LoadingState rows={10} />
      </Card>
    );
  const error = slip.error ?? run.error ?? items.error;
  if (error)
    return (
      <Card>
        <ErrorState
          error={error}
          onRetry={() => {
            void slip.refetch();
            void items.refetch();
          }}
        />
      </Card>
    );
  const s = slip.data;
  if (!s || !run.data)
    return (
      <Card>
        <EmptyState
          icon={FileText}
          title="Bulletin introuvable"
          action={
            <Button variant="outline" onClick={() => navigate('/rh/paie')}>
              <ArrowLeft /> Paies
            </Button>
          }
        />
      </Card>
    );

  const employee = lk.employeeById.get(s.employee_id);
  const doc = (
    <PayslipDocument
      company={company}
      period={run.data.period}
      slip={s}
      items={items.data ?? []}
      employee={employee}
      positionTitle={lk.positionTitle(employee?.position_id)}
      departmentName={lk.departmentName(employee?.department_id)}
      bank={contracts.data?.[0] ?? null}
    />
  );

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        title={`Bulletin · ${employee ? fullName(employee) : ''}`}
        description={
          <span className="capitalize">{formatDate(`${run.data.period}-01`, 'month')}</span>
        }
        icon={FileText}
        primaryAction={{ label: 'Imprimer', icon: Printer, onClick: () => window.print() }}
        actions={
          <Button variant="ghost" onClick={() => navigate(`/rh/paie/${run.data!.id}`)}>
            <ArrowLeft /> Journal
          </Button>
        }
      />
      <Card className="p-5 md:p-8">{doc}</Card>
      <PrintPortal>{doc}</PrintPortal>
    </div>
  );
}
