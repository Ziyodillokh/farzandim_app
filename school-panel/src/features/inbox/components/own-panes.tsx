'use client';

import { Inbox, MessageCircleMore } from 'lucide-react';
import { useCallback, useState } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { SearchInput } from '@/components/common/toolbar';
import type { InboxStatusFilter } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { useInboxList, useInboxThread } from '../hooks';
import { InboxSplit, ListSkeleton, StatusTabs, ThreadSkeleton } from './inbox-layout';
import { ThreadList } from './thread-list';
import { ThreadView } from './thread-view';

type PaneProps = { selected: string | null; onSelect: (id: string | null) => void };

function OwnList({ selected, onSelect }: PaneProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<InboxStatusFilter>('OPEN');
  const [search, setSearch] = useState('');
  const list = useInboxList({ status, search: search || undefined });
  const onSearch = useCallback((value: string) => setSearch(value), []);

  const body = () => {
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    if (list.isLoading) return <ListSkeleton />;
    const items = list.data?.items ?? [];
    if (items.length === 0) return <EmptyState icon={<Inbox />} title={t(`inbox.empty.${status}` as TKey)} description={t('inbox.empty.hint')} />;
    return <ThreadList items={items} selectedId={selected} onSelect={onSelect} />;
  };

  return (
    <>
      <div className="space-y-3 border-b border-border/50 p-4">
        <StatusTabs value={status} onChange={setStatus} />
        <SearchInput value={search} onChange={onSearch} placeholder={t('inbox.searchPlaceholder')} className="sm:w-full" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{body()}</div>
    </>
  );
}

function OwnThreadPane({ selected, onSelect }: PaneProps) {
  const { t } = useI18n();
  const thread = useInboxThread(selected);
  if (!selected) return <EmptyState className="h-full" icon={<MessageCircleMore />} title={t('inbox.select.title')} description={t('inbox.select.hint')} />;
  if (thread.error) return <ErrorState error={thread.error} onRetry={() => void thread.refetch()} />;
  if (!thread.data) return <ThreadSkeleton />;
  return <ThreadView thread={thread.data} onBack={() => onSelect(null)} />;
}

/** «Mening suhbatlarim» — xodimga yozilgan yozishmalar (har bir xodimda). */
export function OwnPanes(props: PaneProps) {
  return <InboxSplit hasSelection={Boolean(props.selected)} list={<OwnList {...props} />} thread={<OwnThreadPane {...props} />} />;
}
