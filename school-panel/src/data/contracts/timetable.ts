import type { Id } from './common';
import type { BellPeriod } from './school';
import type { SubjectKey } from './teaching';

/** Dars jadvali haftasi: dushanba..shanba (ISO 1..6). Yakshanba — dars yo'q. */
export type TimetableWeekday = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Jadvaldagi bitta dars. `periodNo` — sinf smenasidagi DARS (LESSON) davrining raqami.
 * `subject` — kichik harfli fan kaliti (`math`, `native`, …) YOKI erkin matn (≤ 60 belgi).
 */
export type TimetableLesson = {
  weekday: TimetableWeekday;
  periodNo: number;
  subject: string;
  room?: string | null;
  teacherName?: string | null;
};

export type TimetableShift = { id: Id; name: string; periods: BellPeriod[] };

/**
 * Darsning aniqlangan o'qituvchisi (TZ P16; o'qituvchi ilovasidagi «Bugun» shundan): `PINNED` — `teaching.manage` egasi
 * qo'lda bog'lagan, `AUTO` — sinfning faol dars yuklamalaridan (jadvaldagi ism → fan), faqat bir ma'noli bo'lsa.
 */
export type TimetableLessonTeacher = { staffId: Id; fullName: string; source: 'PINNED' | 'AUTO' };

/**
 * `GET` javobidagi dars: saqlangan `id`, o'qituvchi (`null` — topilmadi yoki qo'lda «o'qituvchisiz») va qo'lda bog'lanish
 * AMALDAmi (yuklamasi tugagan xodimga bog'lanish e'tiborsiz — `false`, o'qituvchi avtomatik aniqlanadi).
 */
export type TimetableLessonView = TimetableLesson & { id: Id; teacher: TimetableLessonTeacher | null; teacherPinned: boolean };

/** Sinfda faol dars yuklamasi bor o'qituvchi — qo'lda bog'lash tanlovi (har xodim bir marta, ism bo'yicha). */
export type TimetableTeacherOption = { staffId: Id; fullName: string; subjects: SubjectKey[] };

/** `GET /school/timetable/classes/:classId`. */
export type ClassTimetable = { classId: Id; shift: TimetableShift; lessons: TimetableLessonView[]; teachers: TimetableTeacherOption[] };

/**
 * `PATCH /school/timetable/lessons/:lessonId/teacher` (`teaching.manage`): `AUTO` — avtomatik tanlovga qaytarish; `PINNED` —
 * shu sinfda faol yuklamasi bor xodimga (aks holda `CONFLICT`) yoki `staffId: null` — «o'qituvchisiz». Darhol saqlanadi.
 */
export type LessonTeacherInput = { mode: 'AUTO' } | { mode: 'PINNED'; staffId: Id | null };

/** `PUT /school/timetable/classes/:classId` — haftani to'liq almashtiradi. */
export type TimetableInput = { lessons: TimetableLesson[] };

/** Mock: saqlangan dars + qo'lda bog'lanish (backend `teacher_staff_id`, `teacher_pinned`). */
export type TimetableStoredLesson = TimetableLesson & { teacherStaffId?: Id | null; teacherPinned?: boolean };

/** Mock baza yozuvi: sinfning haftalik jadvali. */
export type TimetableRecord = { classId: Id; lessons: TimetableStoredLesson[] };
