'use client';

import { Lock, ShieldAlert } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback } from 'react';

import { useSession } from '@/auth/use-session';
import { PageHeader } from '@/components/common/page-header';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EscalationPanes } from '@/features/inbox/components/escalation-panes';
import { OwnPanes } from '@/features/inbox/components/own-panes';
import { type InboxView, InboxViewSwitch } from '@/features/inbox/components/view-switch';
import { useEscalationOpenCount } from '@/features/inbox/escalation-hooks';
import { useInboxUnread } from '@/features/inbox/hooks';
import { type TKey, useI18n } from '@/i18n';

export default function InboxPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[34rem] w-full rounded-2xl" />}>
      <InboxScreen />
    </Suspense>
  );
}

/** `/inbox?view=escalations&thread=<id>` — havola va «orqaga» ko'rinish va tanlangan suhbatni saqlaydi. */
function inboxHref(view: InboxView, threadId: string | null): string {
  const params = new URLSearchParams();
  if (view === 'escalations') params.set('view', view);
  if (threadId) params.set('thread', threadId);
  const query = params.toString();
  return query ? `/inbox?${query}` : '/inbox';
}

function InboxScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const isDirector = useSession()?.role === 'DIRECTOR';
  // «Rahbariyatga bildirilgan» faqat direktorda (TZ U55); boshqalarda havola bo'lsa ham o'z qutisi ochiladi.
  const view: InboxView = isDirector && params.get('view') === 'escalations' ? 'escalations' : 'own';
  const selected = params.get('thread');
  const unread = useInboxUnread();
  const openEscalations = useEscalationOpenCount(isDirector);
  const select = useCallback((id: string | null) => router.replace(inboxHref(view, id), { scroll: false }), [router, view]);
  const switchView = useCallback((next: InboxView) => router.push(inboxHref(next, null), { scroll: false }), [router]);
  const leader = view === 'escalations';
  const privacyKey: TKey = leader ? 'inbox.leader.privacy' : isDirector ? 'inbox.privacyDirector' : 'inbox.privacy';

  return (
    <>
      <PageHeader
        title={t('inbox.title')}
        subtitle={t('inbox.subtitle')}
        badge={unread > 0 ? <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">{t('inbox.unreadBadge', { count: unread })}</span> : undefined}
      />

      {isDirector && <InboxViewSwitch view={view} openCount={openEscalations} onChange={switchView} />}

      <Card className="mb-5 flex items-center gap-3 p-4 text-sm">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
          {leader ? <ShieldAlert className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        </span>
        <p className="text-foreground/80">{t(privacyKey)}</p>
      </Card>

      {leader ? <EscalationPanes selected={selected} onSelect={select} /> : <OwnPanes selected={selected} onSelect={select} />}
    </>
  );
}
