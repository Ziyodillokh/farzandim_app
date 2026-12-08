'use client';

import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import type { ParentThreadDetail } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { useEscalateThread } from '../hooks';
import { TopicChip } from './topic-chip';

/** «Rahbariyatga bildirilgan» belgisi — adresat qutisida (sarlavha va ro'yxat). */
export function EscalatedBadge() {
  const { t } = useI18n();
  return (
    <span data-testid="inbox-escalated">
      <TopicChip tone="leader" icon={<ShieldAlert aria-hidden />} label={t('inbox.escalate.badge')} title={t('inbox.escalate.badgeHint')} />
    </span>
  );
}

/**
 * «Rahbariyatga bildirish» (TZ U16): adresat (direktordan boshqa xodim) shu bitta suhbatni direktor bilan ulashadi.
 * Tasdiqlash oynasi aynan nima ochilishini aytadi; bildirilgach tugma o'rnida belgi turadi.
 */
export function EscalateButton({ thread }: { thread: ParentThreadDetail }) {
  const { t } = useI18n();
  const escalate = useEscalateThread();
  const [open, setOpen] = useState(false);

  if (thread.escalatedAt) return <EscalatedBadge />;

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="inbox-escalate">
        <ShieldAlert />
        {t('inbox.escalate.action')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('inbox.escalate.title')}
        description={t('inbox.escalate.description', { name: thread.guardian.fullName })}
        confirmLabel={t('inbox.escalate.confirm')}
        loading={escalate.isPending}
        onConfirm={() => escalate.mutate(thread.id, { onSuccess: () => setOpen(false) })}
      >
        <p className="text-xs text-muted-foreground">{t('inbox.escalate.note')}</p>
      </ConfirmDialog>
    </>
  );
}
