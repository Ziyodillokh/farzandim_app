'use client';

import { CalendarDays, CreditCard, Table2 } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CardsTab } from '@/features/staff-time/components/cards-tab';
import { DayTab } from '@/features/staff-time/components/day-tab';
import { MonthTab } from '@/features/staff-time/components/month-tab';
import { useI18n } from '@/i18n';

type TabKey = 'day' | 'month' | 'cards';

/** Xodimlar davomati: kunlik holat, oylik tabel (Excel) va xodim kartalari. */
export default function StaffAttendancePage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<TabKey>('day');

  return (
    <>
      <PageHeader title={t('staffTime.title')} subtitle={t('staffTime.subtitle')} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <TabsList>
          <TabsTrigger value="day">
            <CalendarDays />
            {t('staffTime.tabs.day')}
          </TabsTrigger>
          <TabsTrigger value="month">
            <Table2 />
            {t('staffTime.tabs.month')}
          </TabsTrigger>
          <TabsTrigger value="cards">
            <CreditCard />
            {t('staffTime.tabs.cards')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="day" className="animate-fade-in">
          <DayTab />
        </TabsContent>
        <TabsContent value="month" className="animate-fade-in">
          <MonthTab />
        </TabsContent>
        <TabsContent value="cards" className="animate-fade-in">
          <CardsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
