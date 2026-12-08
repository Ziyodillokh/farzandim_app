'use client';

import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { InboxStatusFilter } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

const STATUSES: readonly InboxStatusFilter[] = ['OPEN', 'RESOLVED', 'ALL'];

/** Ikki ustun: chapda ro'yxat, o'ngda yozishma (kichik ekranda — tanlanganiga qarab bittasi). */
export function InboxSplit({ hasSelection, list, thread }: { hasSelection: boolean; list: ReactNode; thread: ReactNode }) {
  return (
    <Card className="grid min-h-[34rem] overflow-hidden p-0 lg:grid-cols-[minmax(19rem,24rem)_1fr]">
      <div className={cn('flex min-h-0 flex-col border-border/50 lg:border-r', hasSelection && 'hidden lg:flex')}>{list}</div>
      <div className={cn('min-h-[30rem]', !hasSelection && 'hidden lg:block')}>{thread}</div>
    </Card>
  );
}

export function StatusTabs({ value, onChange }: { value: InboxStatusFilter; onChange: (status: InboxStatusFilter) => void }) {
  const { t } = useI18n();
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as InboxStatusFilter)}>
      <TabsList className="w-full">
        {STATUSES.map((s) => (
          <TabsTrigger key={s} value={s} className="flex-1">
            {t(`inbox.tabs.${s}` as TKey)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export function ListSkeleton() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function ThreadSkeleton() {
  return (
    <div className="space-y-4 p-5">
      <Skeleton className="h-12 w-2/3 rounded-xl" />
      <Skeleton className="h-24 w-4/5 rounded-2xl" />
      <Skeleton className="ml-auto h-16 w-3/5 rounded-2xl" />
    </div>
  );
}
