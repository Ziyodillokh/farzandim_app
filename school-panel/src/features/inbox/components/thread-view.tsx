'use client';

import { CheckCheck, RotateCcw } from 'lucide-react';
import { useEffect } from 'react';

import { useSession } from '@/auth/use-session';
import { Button } from '@/components/ui/button';
import type { EscalatedThreadDetail, ParentThreadDetail } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { useMarkThreadRead, useReplyToThread, useSetThreadStatus } from '../hooks';
import { EscalateButton, EscalatedBadge } from './escalate-button';
import { LeaderThread } from './leader-thread';
import { ThreadFrame } from './thread-frame';
import { TopicChip } from './topic-chip';

type ThreadViewProps =
  | { mode?: 'own'; thread: ParentThreadDetail; onBack?: () => void }
  | { mode: 'leader'; thread: EscalatedThreadDetail; onBack?: () => void };

/**
 * Ota-ona ↔ xodim yozishmasi. `own` — adresatning o'z qutisi (o'qildi, holat, «Rahbariyatga bildirish»); `leader` —
 * direktor ko'radigan bildirilgan suhbat (javob va «hal qilindi», TZ U55).
 */
export function ThreadView(props: ThreadViewProps) {
  if (props.mode === 'leader') return <LeaderThread thread={props.thread} onBack={props.onBack} />;
  return <OwnThread thread={props.thread} onBack={props.onBack} />;
}

function OwnThread({ thread, onBack }: { thread: ParentThreadDetail; onBack?: () => void }) {
  const { t } = useI18n();
  const session = useSession();
  const reply = useReplyToThread();
  const status = useSetThreadStatus();
  const { mutate: markThreadRead } = useMarkThreadRead();
  const resolved = thread.status === 'RESOLVED';
  // Direktor allaqachon rahbariyat — o'z suhbatini bildirmaydi (backend 409).
  const canEscalate = session !== null && session.role !== 'DIRECTOR';

  // Ochilganda o'qilmagan xabarlar (ota-ona va rahbariyat) o'qilgan bo'ladi — nishon va bildirishnoma yo'qoladi.
  useEffect(() => {
    if (thread.unread > 0) markThreadRead(thread.id);
  }, [thread.id, thread.unread, markThreadRead]);

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {canEscalate ? <EscalateButton thread={thread} /> : thread.escalatedAt ? <EscalatedBadge /> : null}
      <TopicChip label={t(`inbox.status.${thread.status}` as TKey)} tone={resolved ? 'success' : 'warning'} />
      <Button
        variant={resolved ? 'outline' : 'secondary'}
        size="sm"
        loading={status.isPending}
        onClick={() => status.mutate({ id: thread.id, status: resolved ? 'OPEN' : 'RESOLVED' })}
        data-testid="inbox-status"
      >
        {resolved ? <RotateCcw /> : <CheckCheck />}
        {t(resolved ? 'inbox.reopen' : 'inbox.resolve')}
      </Button>
    </div>
  );

  return (
    <ThreadFrame
      thread={thread}
      staffLabel={t('inbox.you')}
      actions={actions}
      replyHint={resolved ? t('inbox.reply.resolvedNote') : t('inbox.reply.hint')}
      sending={reply.isPending}
      onSend={(body, onSent) => reply.mutate({ id: thread.id, body }, { onSuccess: onSent })}
      onBack={onBack}
    />
  );
}
