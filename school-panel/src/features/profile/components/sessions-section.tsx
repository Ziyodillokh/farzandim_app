'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Monitor, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { listSessions, revokeSession, type StaffSessionView } from '@/data/http/security';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { deviceLabel } from '../device-label';
import { CollapsibleCard } from './collapsible-card';

const sessionsKey = ['auth', 'sessions'] as const;

/** «Qurilmalarim» (TZ U06): panel va «Parvoz Ustoz» sessiyalari; joriysidan boshqasini chiqarish. */
export function SessionsSection() {
  const { t } = useI18n();
  return <CollapsibleCard title={t('profile.security.devices.title')}>{() => <SessionsList />}</CollapsibleCard>;
}

function SessionsList() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const sessions = useQuery({ queryKey: sessionsKey, queryFn: listSessions });
  const revoke = useMutation({
    mutationFn: (id: string) => revokeSession(id),
    onSuccess: () => {
      toast.success(t('profile.security.devices.revoked'));
      void queryClient.invalidateQueries({ queryKey: sessionsKey });
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });

  if (sessions.isPending) return <Skeleton className="h-24 rounded-xl" />;
  if (sessions.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-destructive">{t('profile.security.devices.loadError')}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => void sessions.refetch()}>
          {t('profile.security.devices.retry')}
        </Button>
      </div>
    );
  }

  const others = sessions.data.filter((s) => !s.current);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('profile.security.devices.hint')}</p>
      <ul className="space-y-2">
        {sessions.data.map((session) => (
          <SessionRow key={session.id} session={session} busy={revoke.isPending && revoke.variables === session.id} onRevoke={() => revoke.mutate(session.id)} />
        ))}
      </ul>
      {others.length === 0 && <p className="text-xs text-muted-foreground">{t('profile.security.devices.empty')}</p>}
    </div>
  );
}

function SessionRow({ session, busy, onRevoke }: { session: StaffSessionView; busy: boolean; onRevoke: () => void }) {
  const { t, formatRelative } = useI18n();
  const mobile = session.channel === 'MOBILE';
  const label = deviceLabel(session, t(mobile ? 'profile.security.devices.phone' : 'profile.security.devices.browser'));
  const Icon = mobile ? Smartphone : Monitor;
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl bg-primary/[0.04] px-3 py-2.5 ring-1 ring-inset ring-border/50 dark:bg-white/[0.03]">
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          <span className="break-words">{label.title}</span>
          {session.current && <Badge variant="success">{t('profile.security.devices.current')}</Badge>}
        </p>
        <p className="text-xs text-muted-foreground">
          {t(mobile ? 'profile.security.devices.mobile' : 'profile.security.devices.web')}
          {label.detail && ` · ${label.detail}`}
        </p>
        <p className="text-xs text-muted-foreground">{t('profile.security.devices.lastUsed', { time: formatRelative(session.lastUsedAt) })}</p>
      </div>
      {!session.current && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={onRevoke}
          aria-label={t('profile.security.devices.revokeFor', { device: label.title })}
        >
          {t('profile.security.devices.revoke')}
        </Button>
      )}
    </li>
  );
}
