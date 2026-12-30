import { Award, Camera, FileText, Pencil, Plus, ScrollText, Wallet } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Can } from '@/auth/Can';
import { notify, QueryState, EmptyState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useList, useUpdate } from '@/data/hooks';
import { CONTRACT_TYPE_LABELS, CONTRACT_TYPES, type Employee } from '@/domain';
import { formatDate, formatMoney, todayIso } from '@/lib/format';
import { InfoRow } from '../Bits';
import { EntityFormDialog, type FieldDef } from '../EntityFormDialog';
import { useHrAccess, useHrLookups } from '../../hooks/useHr';
import { seniority } from '../../lib/endOfContract';
import { EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUS_TONE } from '../../lib/labels';

const opts = (rec: Record<string, string>) =>
  Object.entries(rec).map(([value, label]) => ({ value, label }));

/** Redimensionne une photo (appareil du téléphone ou fichier) en JPEG 320 px. */
async function photoToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image illisible.'));
      i.src = url;
    });
    const size = 320;
    const scale = Math.min(1, size / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function IdentityTab({ employee }: { employee: Employee }) {
  const access = useHrAccess();
  const [edit, setEdit] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const update = useUpdate('employees');

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const photo_url = await photoToDataUrl(file);
      await update.mutateAsync({ id: employee.id, patch: { photo_url } });
      notify.success('Photo mise à jour');
    } catch (e) {
      notify.error(e);
    }
  };

  const fields: FieldDef[] = [
    { name: 'first_name', label: 'Prénom', type: 'text', required: true },
    { name: 'last_name', label: 'Nom', type: 'text', required: true },
    { name: 'phone', label: 'Téléphone', type: 'text', required: true },
    {
      name: 'gender',
      label: 'Sexe',
      type: 'select',
      required: true,
      options: [
        { value: 'M', label: 'Homme' },
        { value: 'F', label: 'Femme' },
      ],
    },
    { name: 'email', label: 'E-mail', type: 'text' },
    { name: 'birth_date', label: 'Date de naissance', type: 'date' },
    { name: 'address', label: 'Adresse', type: 'text' },
    { name: 'id_card_number', label: "N° carte d'identité", type: 'text', advanced: true },
    { name: 'cnss_number', label: 'N° CNSS', type: 'text', advanced: true },
    { name: 'emergency_contact', label: "Contact d'urgence", type: 'text', advanced: true },
  ];

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Identité</CardTitle>
        <div className="flex gap-2">
          {access.updateEmployee && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={(e) => void onPhoto(e.target.files?.[0])}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
                loading={update.isPending}
              >
                <Camera /> Photo
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
                <Pencil /> Modifier
              </Button>
            </>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-8 md:grid-cols-2">
          <InfoRow label="Matricule">{employee.matricule}</InfoRow>
          <InfoRow label="Sexe">{employee.gender === 'F' ? 'Femme' : 'Homme'}</InfoRow>
          <InfoRow label="Date de naissance">{formatDate(employee.birth_date)}</InfoRow>
          <InfoRow label="Téléphone">{employee.phone}</InfoRow>
          <InfoRow label="E-mail">{employee.email ?? '—'}</InfoRow>
          <InfoRow label="Adresse">{employee.address ?? '—'}</InfoRow>
          <InfoRow label="Carte d'identité">{employee.id_card_number ?? '—'}</InfoRow>
          <InfoRow label="N° CNSS">{employee.cnss_number ?? '—'}</InfoRow>
          <InfoRow label="Contact d'urgence">{employee.emergency_contact ?? '—'}</InfoRow>
          <InfoRow label="Code de pointage (QR)">
            <code className="rounded-sm bg-muted px-2 py-0.5 text-xs">{employee.qr_code}</code>
          </InfoRow>
        </dl>
      </CardContent>
      <EntityFormDialog
        open={edit}
        onOpenChange={setEdit}
        entity="employees"
        editId={employee.id}
        title="Modifier l'identité"
        fields={fields}
        defaults={employee}
      />
    </Card>
  );
}

export function PositionTab({ employee }: { employee: Employee }) {
  const access = useHrAccess();
  const lk = useHrLookups();
  const [edit, setEdit] = useState(false);
  const fields: FieldDef[] = [
    {
      name: 'position_id',
      label: 'Poste',
      type: 'select',
      required: true,
      options: (lk.positions.data ?? []).map((p) => ({ value: p.id, label: p.title })),
    },
    {
      name: 'department_id',
      label: 'Département',
      type: 'select',
      required: true,
      options: (lk.departments.data ?? []).map((d) => ({ value: d.id, label: d.name })),
    },
    { name: 'manager_id', label: 'Responsable', type: 'employee' },
    {
      name: 'status',
      label: 'Statut',
      type: 'select',
      required: true,
      options: opts(EMPLOYEE_STATUS_LABELS),
    },
    { name: 'hire_date', label: "Date d'embauche", type: 'date', required: true },
  ];
  const reports = (lk.employees.data ?? []).filter(
    (e) => e.manager_id === employee.id && e.status !== 'sorti',
  );
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Poste</CardTitle>
        {access.updateEmployee && (
          <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
            <Pencil /> Modifier
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-8 md:grid-cols-2">
          <InfoRow label="Poste">{lk.positionTitle(employee.position_id)}</InfoRow>
          <InfoRow label="Département">{lk.departmentName(employee.department_id)}</InfoRow>
          <InfoRow label="Responsable">{lk.name(employee.manager_id)}</InfoRow>
          <InfoRow label="Statut">
            <Badge tone={EMPLOYEE_STATUS_TONE[employee.status]}>
              {EMPLOYEE_STATUS_LABELS[employee.status]}
            </Badge>
          </InfoRow>
          <InfoRow label="Embauche">{formatDate(employee.hire_date, 'medium')}</InfoRow>
          <InfoRow label="Ancienneté">{seniority(employee.hire_date, todayIso())}</InfoRow>
          <InfoRow label="Équipe directe">
            {reports.length ? reports.map((r) => `${r.first_name} ${r.last_name}`).join(', ') : '—'}
          </InfoRow>
        </dl>
      </CardContent>
      <EntityFormDialog
        open={edit}
        onOpenChange={setEdit}
        entity="employees"
        editId={employee.id}
        title="Modifier le poste"
        fields={fields}
        defaults={employee}
      />
    </Card>
  );
}

export function ContractTab({ employee }: { employee: Employee }) {
  const access = useHrAccess();
  const navigate = useNavigate();
  const contracts = useList(
    'contracts',
    { where: { employee_id: employee.id }, orderBy: { field: 'start_date', direction: 'desc' } },
    { enabled: access.viewSalary },
  );
  const [dialog, setDialog] = useState<{ id?: string; defaults: Record<string, unknown> } | null>(
    null,
  );
  const fields: FieldDef[] = [
    {
      name: 'type',
      label: 'Type de contrat',
      type: 'select',
      required: true,
      options: CONTRACT_TYPES.map((t) => ({ value: t, label: CONTRACT_TYPE_LABELS[t] })),
    },
    { name: 'start_date', label: 'Début', type: 'date', required: true },
    { name: 'end_date', label: 'Fin (CDD)', type: 'date' },
    { name: 'base_salary', label: 'Salaire de base mensuel', type: 'money', required: true },
    { name: 'daily_rate', label: 'Taux journalier', type: 'money', hint: 'Journaliers uniquement' },
    { name: 'weekly_hours', label: 'Heures par semaine', type: 'number', required: true },
    {
      name: 'status',
      label: 'Statut',
      type: 'select',
      required: true,
      options: opts({ actif: 'Actif', termine: 'Terminé', resilie: 'Résilié' }),
    },
    { name: 'bank_name', label: 'Banque', type: 'text', advanced: true },
    { name: 'rib', label: 'RIB', type: 'text', advanced: true },
    { name: 'trial_end_date', label: "Fin de période d'essai", type: 'date', advanced: true },
  ];

  const endActions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => navigate(`/rh/employes/${employee.id}/certificat`)}>
        <Award /> Certificat de travail
      </Button>
      {access.viewSalary && (
        <Button variant="outline" onClick={() => navigate(`/rh/employes/${employee.id}/solde`)}>
          <ScrollText /> Solde de tout compte
        </Button>
      )}
    </div>
  );

  if (!access.viewSalary)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Contrat</CardTitle>
          <CardDescription>
            Le salaire et le RIB sont confidentiels (Comptable et Administrateur).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl>
            <InfoRow label="Type de contrat">
              {CONTRACT_TYPE_LABELS[employee.contract_type]}
            </InfoRow>
            <InfoRow label="Embauche">{formatDate(employee.hire_date, 'medium')}</InfoRow>
          </dl>
          {endActions}
        </CardContent>
      </Card>
    );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary-ink" /> Contrats & salaire
          </CardTitle>
          <CardDescription>Confidentiel.</CardDescription>
        </div>
        <Can I="hr.contracts.create">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setDialog({
                defaults: {
                  type: employee.contract_type,
                  start_date: todayIso(),
                  weekly_hours: 40,
                  status: 'actif',
                  base_salary: contracts.data?.[0]?.base_salary,
                },
              })
            }
          >
            <Plus /> Avenant / nouveau contrat
          </Button>
        </Can>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <QueryState
          query={contracts}
          empty={
            <EmptyState
              icon={FileText}
              title="Aucun contrat"
              description="Ajoutez le contrat pour pouvoir lancer la paie."
            />
          }
        >
          {(rows) => (
            <ul className="flex flex-col gap-3">
              {rows.map((c) => (
                <li key={c.id} className="rounded-control border border-border p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {CONTRACT_TYPE_LABELS[c.type]} · depuis le {formatDate(c.start_date)}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.status === 'actif' ? 'success' : 'neutral'}>
                        {c.status === 'actif'
                          ? 'Actif'
                          : c.status === 'termine'
                            ? 'Terminé'
                            : 'Résilié'}
                      </Badge>
                      {access.editContract && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Modifier le contrat"
                          onClick={() => setDialog({ id: c.id, defaults: c })}
                        >
                          <Pencil />
                        </Button>
                      )}
                    </div>
                  </div>
                  <dl className="grid gap-x-8 md:grid-cols-2">
                    <InfoRow label="Salaire de base">{formatMoney(c.base_salary)}</InfoRow>
                    {c.daily_rate !== null && (
                      <InfoRow label="Taux journalier">{formatMoney(c.daily_rate)}</InfoRow>
                    )}
                    <InfoRow label="Heures / semaine">{c.weekly_hours} h</InfoRow>
                    <InfoRow label="Fin">{formatDate(c.end_date)}</InfoRow>
                    <InfoRow label="Banque">{c.bank_name ?? '—'}</InfoRow>
                    <InfoRow label="RIB">{c.rib ?? '—'}</InfoRow>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
        <div>
          <p className="mb-2 text-sm font-medium">Fin de contrat</p>
          {endActions}
        </div>
      </CardContent>
      <EntityFormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        entity="contracts"
        editId={dialog?.id}
        title={dialog?.id ? 'Modifier le contrat' : 'Nouveau contrat'}
        fields={fields}
        defaults={dialog?.defaults ?? {}}
        fixed={{ employee_id: employee.id }}
      />
    </Card>
  );
}
