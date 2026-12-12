'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { api } from '@/data/api';
import type { IsoDate, StaffDayCorrection } from '@/data/contracts';
import type { CardBlockInput } from '@/data/schemas/cards';
import type { StaffCardAssignInput } from '@/data/schemas/staff-time';
import { useI18n } from '@/i18n';
import { formatCardNumber } from '@/lib/card-number';
import { errorKey } from '@/lib/errors';

/** Kunlik holat kirishda kartalar tegizilganda yangilanib turadi. */
const LIVE_MS = 30_000;

export const staffTimeKeys = {
  all: ['staff-time'] as const,
  day: (date: IsoDate | undefined) => ['staff-time', 'day', date ?? 'today'] as const,
  month: (month: string | undefined) => ['staff-time', 'month', month ?? 'current'] as const,
  mine: (month: string | undefined) => ['staff-time', 'mine', month ?? 'current'] as const,
  cards: ['staff-time', 'cards'] as const,
  unknownTaps: ['staff-time', 'cards', 'unknown-taps'] as const,
};

/** Biriktirish oynasi ochiq turganda kirishda tegizilgan karta tez ko'rinsin. */
const UNKNOWN_TAPS_MS = 5_000;

export function useStaffDay(date?: IsoDate) {
  return useQuery({ queryKey: staffTimeKeys.day(date), queryFn: () => api.staffTime.day(date), refetchInterval: LIVE_MS, placeholderData: keepPreviousData });
}

export function useStaffMonth(month?: string) {
  return useQuery({ queryKey: staffTimeKeys.month(month), queryFn: () => api.staffTime.month(month), placeholderData: keepPreviousData });
}

export function useMyStaffMonth(month?: string, enabled = true) {
  return useQuery({ queryKey: staffTimeKeys.mine(month), queryFn: () => api.staffTime.mine(month), enabled });
}

export function useStaffCards() {
  return useQuery({ queryKey: staffTimeKeys.cards, queryFn: () => api.staffTime.cards() });
}

/** Kioskda yaqinda tegizilgan tanilmagan kartalar — faqat biriktirish oynasi ochiq bo'lganda so'raladi. */
export function useUnknownCardTaps(enabled: boolean) {
  return useQuery({ queryKey: staffTimeKeys.unknownTaps, queryFn: () => api.staffTime.unknownTaps(), enabled, refetchInterval: enabled ? UNKNOWN_TAPS_MS : false });
}

/** O'zgarish — butun bo'lim (kun, tabel, kartalar) yangilanadi; xato toast bilan. */
function useStaffTimeMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, onDone?: (result: TResult) => void) {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: staffTimeKeys.all });
      onDone?.(result);
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

export function useAssignStaffCard() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    (input: StaffCardAssignInput) => api.staffTime.assignCard(input),
    (card) =>
      toast.success(
        card.replacedNumber
          ? t('staffTime.cards.assignedReplaced', { number: formatCardNumber(card.number), old: formatCardNumber(card.replacedNumber) })
          : t('staffTime.cards.assigned', { number: formatCardNumber(card.number) }),
      ),
  );
}

export function useBlockStaffCard() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    ({ id, input }: { id: string; input: CardBlockInput }) => api.staffTime.blockCard(id, input),
    () => toast.success(t('staffTime.cards.blocked')),
  );
}

export function useUnblockStaffCard() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    (id: string) => api.staffTime.unblockCard(id),
    () => toast.success(t('staffTime.cards.unblocked')),
  );
}

export function useRemoveStaffCard() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    (id: string) => api.staffTime.removeCard(id),
    () => toast.success(t('staffTime.cards.removed')),
  );
}

export function useCorrectStaffDay() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    ({ staffId, date, input }: { staffId: string; date: IsoDate; input: StaffDayCorrection }) => api.staffTime.correct(staffId, date, input),
    () => toast.success(t('staffTime.correct.saved')),
  );
}

// ── Xodim kartasi partiyasi (bosmaxona navbati) ─────────────────────────
export const staffBatchKey = [...staffTimeKeys.all, 'reservations'] as const;

export function useStaffCardReservations(enabled = true) {
  return useQuery({ queryKey: staffBatchKey, queryFn: () => api.staffCardBatches.list(), enabled });
}

export function useReserveStaffCards() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    (staffIds: string[]) => api.staffCardBatches.reserve(staffIds),
    ({ created }) => (created > 0 ? toast.success(t('staffTime.batch.reserved', { count: created })) : toast.info(t('staffTime.batch.reservedNone'))),
  );
}

export function useCancelStaffReservation() {
  const { t } = useI18n();
  return useStaffTimeMutation(
    (id: string) => api.staffCardBatches.cancel(id),
    () => toast.success(t('cards.batch.cancelled')),
  );
}

/** Ketma-ket biriktirish: natija stansiya ekranida (toast emas). */
export function useBindStaffReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { uid?: string; url?: string } }) => api.staffCardBatches.bind(id, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: staffTimeKeys.all }),
  });
}

export function useImportStaffCards() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: Array<{ number: string; uid: string }>) => api.staffCardBatches.importBindings({ rows }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: staffTimeKeys.all }),
    onError: (error) => toast.error(t(errorKey(error))),
  });
}
