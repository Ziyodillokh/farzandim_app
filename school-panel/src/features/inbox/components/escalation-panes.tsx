'use client';

import { MessageCircleMore, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import type { InboxStatusFilter } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { useEscalation, useEscalationList } from '../escalation-hooks';
import { InboxSplit, ListSkeleton, StatusTabs, ThreadSkeleton } from './inbox-layout';
import { ThreadList } from './thread-list';
import { ThreadView } from './thread-view';

type PaneProps = { selected: string | null; onSelect: (id: string | null) => void };

function EscalationList({ selected, onSelect }: PaneProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<InboxStatusFilter>('OPEN');
  const list = useEscalationList({ status });

  const body = () => {
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    if (list.isLoading) return <ListSkeleton />;
    const items = list.data?.items ?? [];
    if (items.length === 0) {
      return <EmptyState icon={<ShieldAlert />} title={t(`inbox.leader.empty.${status}` as TKey)} description={t('inbox.leader.empty.hint')} />;
    }
    return <ThreadList items={items} selectedId={selected} onSelect={onSelect} />;
  };

  return (
    <>
      <div className="border-b border-border/50 p-4">
        <StatusTabs value={status} onChange={setStatus} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" data-testid="escalation-list">
        {body()}
      </div>
    </>
  );
}

function EscalationThreadPane({ selected, onSelect }: PaneProps) {
  const { t } = useI18n();
  const thread = useEscalation(selected);
  if (!selected) {
    return <EmptyState className="h-full" icon={<MessageCircleMore />} title={t('inbox.leader.select.title')} description={t('inbox.leader.select.hint')} />;
  }
  if (thread.error) return <ErrorState error={thread.error} onRetry={() => void thread.refetch()} />;
  if (!thread.data) return <ThreadSkeleton />;
  return <ThreadView mode="leader" thread={thread.data} onBack={() => onSelect(null)} />;
}

/** «Rahbariyatga bildirilgan» — xodimlar direktor bilan ulashgan suhbatlar (faqat direktor, TZ U55). */
export function EscalationPanes(props: PaneProps) {
  return <InboxSplit hasSelection={Boolean(props.selected)} list={<EscalationList {...props} />} thread={<EscalationThreadPane {...props} />} />;
}
