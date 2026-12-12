'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/data/api';
import type { SubstitutionInput, TimetableLesson } from '@/data/contracts';
import { teachingKeys } from '@/features/teaching/hooks';

export const timetableKeys = {
  all: ['timetable'] as const,
  classes: ['timetable', 'classes'] as const,
  detail: (classId: string) => ['timetable', 'class', classId] as const,
  substitutionsAll: ['timetable', 'substitutions'] as const,
  substitutions: (classId: string) => ['timetable', 'substitutions', classId] as const,
};

/** Sinf tanlagich uchun doiradagi sinflar (sinf rahbari — faqat o'z sinfi, servisda cheklangan). */
export function useTimetableClasses() {
  return useQuery({ queryKey: timetableKeys.classes, queryFn: () => api.classes.list(), staleTime: 60_000 });
}

export function useTimetable(classId: string | null) {
  return useQuery({
    queryKey: timetableKeys.detail(classId ?? ''),
    queryFn: () => api.timetable.get(classId ?? ''),
    enabled: Boolean(classId),
  });
}

/**
 * Haftani to'liq almashtirish. Javobdan faqat `teachingSync` (yuklama xulosasi) olinadi — muvaffaqiyatda so'rovlar yangilanadi.
 * Xatolar (jumladan 400 → katakchalar) chaqiruvchida qayta ishlanadi.
 */
export function useSaveTimetable(classId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (lessons: TimetableLesson[]) => api.timetable.save(classId ?? '', { lessons }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
      // Jadvaldan dars yuklamasi (va kerak bo'lsa maktab fani) tuziladi — yuklama, xodim sinflari va fanlar ro'yxatlari yangilanadi.
      void queryClient.invalidateQueries({ queryKey: teachingKeys.all });
      void queryClient.invalidateQueries({ queryKey: teachingKeys.customSubjects });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });
}

/** Sinfning bugundan boshlab o'rinbosarlari va o'rinbosar tanlovi (`timetable.manage`, faqat doiradagi sinf uchun yoqiladi). */
export function useSubstitutions(classId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: timetableKeys.substitutions(classId ?? ''),
    queryFn: () => api.timetable.substitutions(classId ?? undefined),
    enabled: enabled && Boolean(classId),
  });
}

/**
 * O'rinbosar tayinlash / olib tashlash — muvaffaqiyatda faqat o'rinbosarlar ro'yxati yangilanadi (jadval qoralamasi tegilmaydi).
 * Xatolar (maydon xatolari, 409) chaqiruvchida qayta ishlanadi.
 */
export function useAddSubstitution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SubstitutionInput) => api.timetable.addSubstitution(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: timetableKeys.substitutionsAll }),
  });
}

export function useRemoveSubstitution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.timetable.removeSubstitution(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: timetableKeys.substitutionsAll }),
  });
}
