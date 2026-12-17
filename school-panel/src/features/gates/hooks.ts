'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { api } from '@/data/api';
import type { GateDeviceView } from '@/data/contracts';
import type { GateNameInput } from '@/data/schemas/gates';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';

/** Ro'yxat shu oraliqda yangilanadi (qurilma har 60 s da aloqa beradi). */
const LIST_REFRESH_MS = 15_000;
/** Ulash oynasi ochiq turganda — tezroq: «Ulandi ✓» darhol ko'rinsin. */
const PAIRING_WATCH_MS = 5_000;

export const gateKeys = {
  all: ['gates'] as const,
  list: () => ['gates', 'list'] as const,
};

export function useGateDevices() {
  return useQuery({ queryKey: gateKeys.list(), queryFn: () => api.gates.list(), refetchInterval: LIST_REFRESH_MS });
}

/** Ulash oynasi: ro'yxat bilan bir kalit (ma'lumot umumiy), lekin har 5 s da — faqat kerakli qurilma tanlanadi. */
export function useGateDeviceWatch(id: string) {
  return useQuery({
    queryKey: gateKeys.list(),
    queryFn: () => api.gates.list(),
    refetchInterval: PAIRING_WATCH_MS,
    select: (devices: GateDeviceView[]) => devices.find((d) => d.id === id),
  });
}

/** Qurilma o'zgarishi — ro'yxat yangilanadi; xato toast bilan (masalan, 10 ta chegara). */
function useGateMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, onDone?: (result: TResult) => void) {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: gateKeys.all });
      onDone?.(result);
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

/** Natija (kod) oynada ko'rsatiladi — toast kerak emas. */
export function useCreateGate() {
  return useGateMutation((input: GateNameInput) => api.gates.create(input));
}

export function useNewGatePairCode() {
  return useGateMutation((id: string) => api.gates.newPairCode(id));
}

export function useRenameGate() {
  const { t } = useI18n();
  return useGateMutation(
    ({ id, input }: { id: string; input: GateNameInput }) => api.gates.rename(id, input),
    () => toast.success(t('gates.renamed')),
  );
}

export function useRemoveGate() {
  const { t } = useI18n();
  return useGateMutation(
    (id: string) => api.gates.remove(id),
    () => toast.success(t('gates.removed')),
  );
}

/** Oyna nishoni: yopilish animatsiyasi davomida oxirgi nishon saqlanadi (matn bo'shab «sakramaydi»). */
export function useDialogTarget<T>() {
  const [state, setState] = useState<{ target: T | null; open: boolean }>({ target: null, open: false });
  const show = useCallback((target: T) => setState({ target, open: true }), []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  return { target: state.target, open: state.open, show, close };
}
