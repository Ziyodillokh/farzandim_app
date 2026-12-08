'use client';

import { Inbox, ShieldAlert } from 'lucide-react';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';

export type InboxView = 'own' | 'escalations';

/** Direktor uchun: o'z suhbatlari va xodimlar rahbariyatga bildirgan suhbatlar (ochiqlari soni bilan). */
export function InboxViewSwitch({ view, openCount, onChange }: { view: InboxView; openCount: number; onChange: (view: InboxView) => void }) {
  const { t } = useI18n();
  return (
    <Tabs value={view} onValueChange={(v) => onChange(v as InboxView)} className="mb-5">
      <TabsList aria-label={t('inbox.views.label')} className="h-auto flex-wrap">
        <TabsTrigger value="own" data-testid="inbox-view-own">
          <Inbox />
          {t('inbox.views.own')}
        </TabsTrigger>
        <TabsTrigger value="escalations" data-testid="inbox-view-escalations">
          <ShieldAlert />
          {t('inbox.views.escalations')}
          {openCount > 0 && (
            <>
              <span
                className="flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-[0.68rem] font-bold tabular-nums text-white"
                aria-hidden
                data-testid="escalations-open-count"
              >
                {openCount}
              </span>
              <span className="sr-only">{t('inbox.views.openCount', { count: openCount })}</span>
            </>
          )}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
