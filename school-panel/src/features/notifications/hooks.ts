'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession } from '@/auth/use-session';
import { api } from '@/data/api';
import type { NotificationItem, NotificationReadRef } from '@/data/contracts';

export const NOTIFICATIONS_KEY = ['notifications'] as const;
const REFETCH_MS = 30_000;

export function useNotificationFeed() {
  const session = useSession();
  return useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => api.notifications.feed(),
    enabled: Boolean(session),
    refetchInterval: REFETCH_MS,
  });
}

/**
 * O'qilganlik serverda (TZ U44 — telefonda o'qilgan = webda o'qilgan). Belgi darhol ko'rinadi (optimistik), so'ng lenta
 * serverdan yangilanadi; xatoda — serverdagi holat qaytadi.
 */
function useReadMutation<TVars>(mutate: (vars: TVars) => Promise<unknown>, apply: (items: NotificationItem[], vars: TVars) => NotificationItem[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mutate,
    onMutate: async (vars: TVars) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_KEY });
      queryClient.setQueryData<NotificationItem[]>(NOTIFICATIONS_KEY, (items) => (items ? apply(items, vars) : items));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}

export function useMarkNotificationsRead() {
  return useReadMutation(
    (refs: NotificationReadRef[]) => api.notifications.markRead({ items: refs }),
    (items, refs) => items.map((i) => (refs.some((r) => r.id === i.id && r.at === i.at) ? { ...i, read: true } : i)),
  );
}

export function useMarkAllNotificationsRead() {
  return useReadMutation(
    () => api.notifications.markAllRead(),
    (items) => items.map((i) => ({ ...i, read: true })),
  );
}
