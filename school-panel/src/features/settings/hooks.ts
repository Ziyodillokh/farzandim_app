'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { api } from '@/data/api';
import type { PublicPageInput } from '@/data/schemas/public-page';
import type { NotifyPolicyInput, SchoolProfileInput, SchoolZoneInput } from '@/data/schemas/school';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';

function useSettingsMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, success: (vars: TVars) => string) {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_result, vars) => {
      void queryClient.invalidateQueries();
      toast.success(success(vars));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

export function useUpdateProfile() {
  const { t } = useI18n();
  return useSettingsMutation((input: SchoolProfileInput) => api.school.updateProfile(input), () => t('settings.profile.saved'));
}

/** 1–4-sinflarda ilovadan uy ishi (P20c): faqat bayroq yuboriladi — profilning qolgan maydonlariga tegilmaydi. */
export function useSetPrimaryHomework() {
  const { t } = useI18n();
  return useSettingsMutation(
    (enabled: boolean) => api.school.setPrimaryHomework(enabled),
    (enabled) => t(enabled ? 'settings.primaryHomework.enabled' : 'settings.primaryHomework.disabled'),
  );
}

export function useSetLogo() {
  const { t } = useI18n();
  return useSettingsMutation(
    (logo: string | null) => api.school.setLogo(logo),
    (logo) => t(logo ? 'settings.logo.uploaded' : 'settings.logo.removed'),
  );
}

export function useSetZone() {
  const { t } = useI18n();
  return useSettingsMutation((input: SchoolZoneInput) => api.school.setZone(input), () => t('settings.zone.saved'));
}

export function useClearZone() {
  const { t } = useI18n();
  return useSettingsMutation(() => api.school.clearZone(), () => t('settings.zone.removed'));
}

export const publicPageKeys = { all: ['school', 'public-page'] as const };

/** Karta QR'i: identifikator birinchi ochilganda yaratiladi va o'zgarmaydi. */
export function usePublicPage() {
  return useQuery({ queryKey: publicPageKeys.all, queryFn: () => api.school.getPublicPage(), staleTime: 60_000 });
}

export function useUpdatePublicPage() {
  const { t } = useI18n();
  return useSettingsMutation((input: PublicPageInput) => api.school.updatePublicPage(input), () => t('settings.publicPage.saved'));
}

/** Demo ma'lumotlarni tiklash (sinxron servis) — barcha so'rovlar yangilanadi. */
export function useDemoReset(): () => boolean {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return () => {
    try {
      api.demo.reset();
      void queryClient.invalidateQueries();
      toast.success(t('demo.resetDone'));
      return true;
    } catch (error) {
      toast.error(t(errorKey(error)));
      return false;
    }
  };
}

export const notifyPolicyKeys = { all: ['school', 'notify-policy'] as const };

/** Sokin soatlar (TZ U41) — faqat `settings.manage` egalari uchun chaqiriladi. */
export function useNotifyPolicy() {
  return useQuery({ queryKey: notifyPolicyKeys.all, queryFn: () => api.school.getNotifyPolicy(), staleTime: 60_000 });
}

export function useUpdateNotifyPolicy() {
  const { t } = useI18n();
  return useSettingsMutation((input: NotifyPolicyInput) => api.school.updateNotifyPolicy(input), () => t('settings.quietHours.saved'));
}
