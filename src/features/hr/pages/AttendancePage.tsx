import { Clock, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { todayIso } from '@/lib/format';
import { HolidaysSettings } from '../components/attendance/HolidaysSettings';
import { MonthCalendar, MonthReport } from '../components/attendance/MonthViews';
import { TodayPunch } from '../components/attendance/TodayPunch';
import { QR_INPUT_ID } from '../components/QrScanner';

const TABS = ['jour', 'calendrier', 'synthese', 'feries'] as const;

export default function AttendancePage() {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState(todayIso().slice(0, 7));
  const tab = (TABS as readonly string[]).includes(params.get('onglet') ?? '')
    ? params.get('onglet')!
    : 'jour';
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Présences"
        description="Pointage du jour, calendrier, retards et heures supplémentaires."
        icon={Clock}
        primaryAction={{
          label: 'Pointer un badge',
          icon: QrCode,
          permission: 'hr.attendance.create',
          onClick: () => {
            setParams({ onglet: 'jour' }, { replace: true });
            window.setTimeout(() => document.getElementById(QR_INPUT_ID)?.focus(), 50);
          },
        }}
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ onglet: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="jour">Pointage du jour</TabsTrigger>
          <TabsTrigger value="calendrier">Calendrier</TabsTrigger>
          <TabsTrigger value="synthese">Retards & heures sup</TabsTrigger>
          <TabsTrigger value="feries">Jours fériés & horaires</TabsTrigger>
        </TabsList>
        <TabsContent value="jour">
          <TodayPunch />
        </TabsContent>
        <TabsContent value="calendrier">
          <MonthCalendar period={period} onPeriod={setPeriod} />
        </TabsContent>
        <TabsContent value="synthese">
          <MonthReport period={period} onPeriod={setPeriod} />
        </TabsContent>
        <TabsContent value="feries">
          <HolidaysSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
