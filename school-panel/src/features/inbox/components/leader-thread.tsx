'use client';

import { CheckCheck, UserRound } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { EscalatedThreadDetail } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { useLeaderReply, useLeaderResolve } from '../escalation-hooks';
import { ThreadFrame } from './thread-frame';
import { TopicChip } from './topic-chip';

/**
 * Direktor ko'radigan «Rahbariyatga bildirilgan» suhbat (TZ U55): adresat (ustoz) ko'rsatiladi, javob suhbatning
 * o'zida (ota-onaga ham, ustozga ham), «Hal qilindi». O'qildi belgisi, qayta ochish va bildirish yo'q — ular adresatniki.
 */
export function LeaderThread({ thread, onBack }: { thread: EscalatedThreadDetail; onBack?: () => void }) {
  const { t } = useI18n();
  const reply = useLeaderReply();
  const resolve = useLeaderResolve();
  const resolved = thread.status === 'RESOLVED';

  const subtitle = (
    <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm font-medium text-violet-700 dark:text-violet-300" data-testid="inbox-addressee">
      <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {t('inbox.leader.addressee', { name: thread.teacher.fullName })}
    </p>
  );

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <TopicChip label={t(`inbox.status.${thread.status}` as TKey)} tone={resolved ? 'success' : 'warning'} />
      {!resolved && (
        <Button variant="secondary" size="sm" loading={resolve.isPending} onClick={() => resolve.mutate(thread.id)} data-testid="leader-resolve">
          <CheckCheck />
          {t('inbox.resolve')}
        </Button>
      )}
    </div>
  );

  return (
    <ThreadFrame
      thread={thread}
      staffLabel={thread.teacher.fullName}
      subtitle={subtitle}
      actions={actions}
      replyHint={resolved ? t('inbox.leader.resolvedNote') : t('inbox.leader.replyHint')}
      sending={reply.isPending}
      onSend={(body, onSent) => reply.mutate({ id: thread.id, body }, { onSuccess: onSent })}
      onBack={onBack}
    />
  );
}
