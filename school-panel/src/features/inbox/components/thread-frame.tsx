'use client';

import { ArrowLeft, Check, CheckCheck, Send } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PARENT_REPLY_MAX, type ParentMessage, type ParentThreadDetail } from '@/data/contracts';
import { type TKey, useI18n } from '@/i18n';
import { cn, initials } from '@/lib/utils';
import { TopicChip } from './topic-chip';

const QUICK_REPLIES: readonly TKey[] = ['inbox.quick.received', 'inbox.quick.control', 'inbox.quick.meet', 'inbox.quick.tomorrow', 'inbox.quick.thanks'];

/** Adresat qutisi ham, direktor ko'rinishi ham shu shaklni beradi (direktorda `unread` yo'q). */
export type FrameThread = Omit<ParentThreadDetail, 'unread'>;

/** `staffLabel` — adresat xodim xabarlari muallifi («Siz» yoki ustoz ismi); rahbariyat xabari — `byName` bilan. */
function Bubble({ message, guardianName, staffLabel }: { message: ParentMessage; guardianName: string; staffLabel: string }) {
  const { t, formatDate } = useI18n();
  const staff = message.author === 'STAFF';
  const leader = staff && Boolean(message.byName);
  const author = !staff ? guardianName : message.byName ? t('inbox.leaderLabel', { name: message.byName }) : staffLabel;
  return (
    <li className={cn('flex flex-col gap-1', staff ? 'items-end' : 'items-start')} data-author={message.author} data-leader={leader || undefined} data-testid="inbox-message">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className={cn('font-medium', leader ? 'text-violet-700 dark:text-violet-300' : 'text-foreground/80')} data-testid="inbox-message-author">
          {author}
        </span>
        {message.topic && !staff && <TopicChip label={t(`inbox.topics.${message.topic}` as TKey)} />}
        <time dateTime={message.createdAt} className="tabular-nums">
          {formatDate(message.createdAt, 'd MMM, HH:mm')}
        </time>
      </div>
      <p
        className={cn(
          'max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ring-1 ring-inset',
          !staff && 'rounded-tl-md bg-white/60 text-foreground/90 ring-border/60 dark:bg-white/[0.05]',
          staff && !leader && 'rounded-tr-md bg-primary/10 text-foreground ring-primary/25',
          leader && 'rounded-tr-md bg-violet-500/10 text-foreground ring-violet-500/25',
        )}
      >
        {message.body}
      </p>
      {staff && (
        <span className="flex items-center gap-1 text-2xs text-muted-foreground">
          {message.seen ? <CheckCheck className="h-3 w-3 text-primary" aria-hidden /> : <Check className="h-3 w-3" aria-hidden />}
          {t(message.seen ? 'inbox.seen' : 'inbox.sent')}
        </span>
      )}
    </li>
  );
}

function Composer({ threadId, hint, sending, onSend }: { threadId: string; hint: string; sending: boolean; onSend: (text: string, onSent: () => void) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const text = draft.trim();

  useEffect(() => setDraft(''), [threadId]);

  const send = () => {
    if (!text || sending) return;
    onSend(text, () => {
      setDraft('');
      inputRef.current?.focus();
    });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      send();
    }
  };

  return (
    <div className="border-t border-border/50 bg-primary/[0.03] px-4 py-4 sm:px-5" data-testid="inbox-composer">
      <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label={t('inbox.quick.title')}>
        {QUICK_REPLIES.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setDraft(t(key));
              inputRef.current?.focus();
            }}
            className="rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-foreground/80 ring-1 ring-inset ring-border/70 transition-colors hover:bg-primary/10 hover:text-primary hover:ring-primary/30 dark:bg-white/[0.05]"
          >
            {t(key)}
          </button>
        ))}
      </div>
      <Label htmlFor="inbox-reply" className="sr-only">
        {t('inbox.reply.title')}
      </Label>
      <Textarea
        id="inbox-reply"
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t('inbox.reply.placeholder')}
        rows={3}
        maxLength={PARENT_REPLY_MAX}
        aria-describedby="inbox-reply-hint"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p id="inbox-reply-hint" className="text-xs text-muted-foreground">
          {hint} · {t('inbox.reply.shortcut')}
        </p>
        <Button onClick={send} loading={sending} disabled={!text} data-testid="inbox-send">
          <Send />
          {t('inbox.reply.send')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Ota-ona ↔ xodim yozishmasi ramkasi: sarlavha (o'ng tomonda — `actions`), xabarlar va javob oynasi. Qaysi amallar
 * borligi (adresat yoki direktor ko'rinishi) chaqiruvchida — `thread-view.tsx`, `leader-thread.tsx`.
 */
export function ThreadFrame({
  thread,
  staffLabel,
  subtitle,
  actions,
  replyHint,
  sending,
  onSend,
  onBack,
}: {
  thread: FrameThread;
  staffLabel: string;
  subtitle?: ReactNode;
  actions: ReactNode;
  replyHint: string;
  sending: boolean;
  onSend: (text: string, onSent: () => void) => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const logRef = useRef<HTMLOListElement>(null);
  const count = thread.messages.length;
  const relation = t(`inbox.relation.${thread.guardian.relation}` as TKey);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [count, thread.id]);

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={t('inbox.log')} data-testid="inbox-thread">
      <header className="flex flex-wrap items-center gap-3 border-b border-border/50 px-4 py-3.5 sm:px-5">
        {onBack && (
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label={t('inbox.back')} className="lg:hidden">
            <ArrowLeft />
          </Button>
        )}
        <Avatar className="h-11 w-11">
          <AvatarFallback className="font-semibold">{initials(thread.guardian.fullName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{t('inbox.guardianOf', { name: thread.guardian.fullName, relation })}</p>
          <p className="truncate text-sm text-muted-foreground">{t('inbox.studentLine', { name: thread.student.name, className: thread.student.className })}</p>
          {subtitle}
        </div>
        {actions}
      </header>

      <ol
        ref={logRef}
        role="log"
        aria-label={t('inbox.log')}
        tabIndex={0}
        className="min-h-[14rem] flex-1 space-y-4 overflow-y-auto px-4 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
      >
        {thread.messages.map((m) => (
          <Bubble key={m.id} message={m} guardianName={thread.guardian.fullName} staffLabel={staffLabel} />
        ))}
      </ol>

      <Composer threadId={thread.id} hint={replyHint} sending={sending} onSend={onSend} />
    </section>
  );
}
