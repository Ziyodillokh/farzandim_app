'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { api } from '@/data/api';
import type { EscalatedThreadDetail, EscalationsFilter } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';

/** «Rahbariyatga bildirilgan» suhbatlar — faqat direktor (TZ U55; backend `leader-escalations.ts`). */
export const escalationKeys = {
  all: ['escalations'] as const,
  lists: ['escalations', 'list'] as const,
  list: (filter: EscalationsFilter) => ['escalations', 'list', filter] as const,
  thread: (id: string) => ['escalations', 'thread', id] as const,
};

const REFETCH_MS = 45_000;
/** Ko'rinish tugmasidagi nishon uchun: faqat `counts.open` kerak. */
const OPEN_COUNT_FILTER: EscalationsFilter = { status: 'OPEN', limit: 1 };

export function useEscalationList(filter: EscalationsFilter) {
  return useQuery({
    queryKey: escalationKeys.list(filter),
    queryFn: () => api.escalations.list(filter),
    placeholderData: keepPreviousData,
    refetchInterval: REFETCH_MS,
  });
}

/** Ochiq bildirilgan suhbatlar soni — faqat direktorda so'raladi. */
export function useEscalationOpenCount(enabled: boolean): number {
  const query = useQuery({
    queryKey: escalationKeys.list(OPEN_COUNT_FILTER),
    queryFn: () => api.escalations.list(OPEN_COUNT_FILTER),
    enabled,
    refetchInterval: REFETCH_MS,
  });
  return query.data?.counts.open ?? 0;
}

export function useEscalation(id: string | null) {
  return useQuery({
    queryKey: escalationKeys.thread(id ?? ''),
    queryFn: () => api.escalations.get(id ?? ''),
    enabled: Boolean(id),
    refetchInterval: REFETCH_MS,
  });
}

function useApplyEscalation() {
  const qc = useQueryClient();
  return (thread: EscalatedThreadDetail) => {
    qc.setQueryData(escalationKeys.thread(thread.id), thread);
    void qc.invalidateQueries({ queryKey: escalationKeys.lists });
  };
}

/** Direktor javobi — ota-onaga va adresat ustozga ko'rinadi. */
export function useLeaderReply() {
  const { t } = useI18n();
  const apply = useApplyEscalation();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => api.escalations.reply(id, body),
    onSuccess: (thread) => {
      apply(thread);
      toast.success(t('inbox.leader.sent'));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

/** «Hal qilindi» (✓) — qayta ochish faqat adresatda. */
export function useLeaderResolve() {
  const { t } = useI18n();
  const apply = useApplyEscalation();
  return useMutation({
    mutationFn: (id: string) => api.escalations.resolve(id),
    onSuccess: (thread) => {
      apply(thread);
      toast.success(t('inbox.leader.resolved'));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}
