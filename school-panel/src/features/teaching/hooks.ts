'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { api } from '@/data/api';
import type { CustomSubject, RoleKey, TeachingAssignment, TeachingFilter } from '@/data/contracts';
import type { CustomSubjectCreateInput, TeachingCreateInput, TeachingUpdateInput } from '@/data/schemas/teaching';
import { type TKey, useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';

/** Yuklama beriladigan rollar (backend: faol TEACHER yoki HOMEROOM). */
export const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM'];

export const teachingKeys = {
  all: ['teaching'] as const,
  list: (filter: TeachingFilter) => ['teaching', 'list', filter] as const,
  /** Maktab fanlari (dars yuklamasi va jadval fan tanlovida). */
  customSubjects: ['customSubjects'] as const,
};

export function useTeachingAssignments(filter: TeachingFilter, enabled = true) {
  return useQuery({ queryKey: teachingKeys.list(filter), queryFn: () => api.teaching.list(filter), placeholderData: keepPreviousData, enabled });
}

/** Faol fan o'qituvchilari va sinf rahbarlari (filtr va «Yuklama qo'shish» oynasi uchun). */
export function useTeachingStaffOptions(enabled = true) {
  return useQuery({
    queryKey: ['staff', 'options', 'all'],
    queryFn: () => api.staff.options(),
    enabled,
    select: (rows) => rows.filter((s) => TEACHING_ROLES.includes(s.role)),
  });
}

/** O'zgarish — yuklama ro'yxatlari yangilanadi; muvaffaqiyat va xato toast bilan (`TEACHING_DUPLICATE` — aniq xabar). */
function useTeachingMutation<TVars>(fn: (vars: TVars) => Promise<TeachingAssignment>, successKey: TKey) {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      // Fan o'qituvchisining xodim formasidagi sinflari ham yuklamadan olinadi — xodimlar ro'yxati ham yangilanadi.
      void queryClient.invalidateQueries({ queryKey: teachingKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
      // Maktab fanining «yuklamada bor» belgisi (o'chirish taqiqi) yuklama o'zgarganda o'zgaradi.
      void queryClient.invalidateQueries({ queryKey: teachingKeys.customSubjects });
      toast.success(t(successKey));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

export function useCreateTeaching() {
  return useTeachingMutation((input: TeachingCreateInput) => api.teaching.create(input), 'teaching.toast.created');
}

export function useUpdateTeaching() {
  return useTeachingMutation(({ id, input }: { id: string; input: TeachingUpdateInput }) => api.teaching.update(id, input), 'teaching.toast.updated');
}

/** Yakunlash: oxirgi kun — kecha (bugundan huquq tugaydi). */
export function useEndTeaching() {
  // Tugash sanasini server hisoblaydi (Toshkent kuni) — brauzer soati yoki vaqt zonasi xato bermasin.
  return useTeachingMutation((id: string) => api.teaching.update(id, { end: true }), 'teaching.toast.ended');
}

/** Maktab fanlari (lug'atda yo'q), nomi bo'yicha. */
export function useCustomSubjects(enabled = true) {
  return useQuery({ queryKey: teachingKeys.customSubjects, queryFn: () => api.teaching.customSubjects(), enabled, staleTime: 60_000 });
}

/** Maktab fani qo'shish: shu nomli fan bor bo'lsa — server o'shani qaytaradi (takror yaratilmaydi). */
export function useCreateCustomSubject() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: (input: CustomSubjectCreateInput): Promise<CustomSubject> => api.teaching.createCustomSubject(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teachingKeys.customSubjects });
      toast.success(t('teaching.toast.subjectCreated'));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}

/** Maktab fanini o'chirish (`teaching.manage`): yuklamada ishlatilgani — 409 `SUBJECT_IN_USE`. */
export function useDeleteCustomSubject() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: (id: string) => api.teaching.deleteCustomSubject(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teachingKeys.customSubjects });
      toast.success(t('teaching.toast.subjectDeleted'));
    },
    onError: (error) => toast.error(t(errorKey(error))),
  });
}
