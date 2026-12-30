import type { Employee, Payslip, PayslipItem } from '@/domain';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { formatHours } from '../lib/payroll';
import { DocumentHeader, type CompanyInfo } from './Print';

/** Bulletin de paie (écran et impression). */
export function PayslipDocument({
  company,
  period,
  slip,
  items,
  employee,
  positionTitle,
  departmentName,
  bank,
  className,
}: {
  company: CompanyInfo;
  period: string;
  slip: Payslip;
  items: PayslipItem[];
  employee: Employee | undefined;
  positionTitle: string;
  departmentName: string;
  bank?: { bank_name: string | null; rib: string | null } | null;
  className?: string;
}) {
  const order = { gain: 0, cotisation_salariale: 1, retenue: 2, cotisation_patronale: 3 } as const;
  const sorted = [...items].sort((a, b) => order[a.kind] - order[b.kind]);
  const rate = (i: PayslipItem) =>
    i.rate === null
      ? ''
      : i.code === 'HS'
        ? `× ${formatNumber(i.rate, 2)}`
        : `${formatNumber(i.rate, 2)} %`;
  return (
    <article className={cn('flex flex-col gap-4 text-sm', className)}>
      <DocumentHeader
        company={company}
        title="Bulletin de paie"
        subtitle={<span className="capitalize">{formatDate(`${period}-01`, 'month')}</span>}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-control border border-border p-3">
          <p className="font-display text-base font-semibold">
            {employee ? `${employee.first_name} ${employee.last_name}` : '—'}
          </p>
          <p className="text-muted-foreground">
            {positionTitle} · {departmentName}
          </p>
          <p className="text-muted-foreground">
            Matricule {employee?.matricule ?? '—'} · CNSS {employee?.cnss_number ?? '—'}
          </p>
          <p className="text-muted-foreground">Embauché le {formatDate(employee?.hire_date)}</p>
        </div>
        <div className="rounded-control border border-border p-3">
          <p>
            Jours travaillés :{' '}
            <span className="num font-medium">{formatNumber(slip.worked_days, 1)}</span>
          </p>
          <p>
            Heures supplémentaires :{' '}
            <span className="num font-medium">{formatHours(slip.overtime_hours)} h</span>
          </p>
          <p>
            Salaire de base contractuel :{' '}
            <span className="num font-medium">{formatMoney(slip.base_salary)}</span>
          </p>
          {bank && (bank.bank_name || bank.rib) && (
            <p className="text-muted-foreground">
              Paiement : {bank.bank_name ?? ''} {bank.rib ?? ''}
            </p>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 text-left font-medium">
                Rubrique
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Base
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Taux
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Gains
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Retenues
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Part patronale
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((i) => (
              <tr key={i.id} className="border-b border-border/60">
                <td className="py-1.5">{i.label}</td>
                <td className="num py-1.5 text-right">
                  {i.base !== null ? formatMoney(i.base, { withCurrency: false }) : ''}
                </td>
                <td className="num py-1.5 text-right">{rate(i)}</td>
                <td className="num py-1.5 text-right">
                  {i.kind === 'gain' ? formatMoney(i.amount, { withCurrency: false }) : ''}
                </td>
                <td className="num py-1.5 text-right">
                  {i.kind === 'retenue' || i.kind === 'cotisation_salariale'
                    ? formatMoney(i.amount, { withCurrency: false })
                    : ''}
                </td>
                <td className="num py-1.5 text-right text-muted-foreground">
                  {i.kind === 'cotisation_patronale'
                    ? formatMoney(i.amount, { withCurrency: false })
                    : ''}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-medium">
              <td className="pt-2">Totaux</td>
              <td />
              <td />
              <td className="num pt-2 text-right">
                {formatMoney(slip.gross, { withCurrency: false })}
              </td>
              <td className="num pt-2 text-right">
                {formatMoney(slip.employee_deductions, { withCurrency: false })}
              </td>
              <td className="num pt-2 text-right text-muted-foreground">
                {formatMoney(slip.employer_charges, { withCurrency: false })}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="text-xs text-muted-foreground">
          <p>
            Salaire brut : {formatMoney(slip.gross)} · Coût employeur :{' '}
            {formatMoney(slip.gross + slip.employer_charges)}
          </p>
          <p>Montants en FCFA. Barème et taux paramétrables, à valider par le comptable.</p>
          {slip.paid_at && <p>Payé le {formatDate(slip.paid_at)}</p>}
        </div>
        <div className="rounded-card border border-primary/40 bg-primary/10 px-5 py-3 text-right">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Net à payer</p>
          <p className="num font-display text-2xl font-bold text-primary-ink">
            {formatMoney(slip.net)}
          </p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-8 text-xs text-muted-foreground">
        <p className="border-t border-border pt-2">Signature de l’employeur</p>
        <p className="border-t border-border pt-2">Signature du salarié</p>
      </div>
    </article>
  );
}
