import type { Id, IsoDate } from './common';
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
  /**
   * `PUT` da — darsning o'qituvchisi: xodim id — qo'lda bog'lanadi (`teaching.manage` egasi saqlasa, dars yuklamasi jadvaldan
   * o'zi tuziladi); `null` — bog'lanmagan (avtomatik aniqlanadi); yo'q — eski xatti-harakat (fan o'zgarmasa bog'lanish qoladi).
   */
  teacherStaffId?: Id | null;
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

/** Sinfda faol dars yuklamasi bor o'qituvchi (har xodim bir marta, ism bo'yicha) — katakdagi o'qituvchi tanlovi uchun. */
export type TimetableTeacherOption = {
  staffId: Id;
  fullName: string;
  subjects: SubjectKey[];
  /** Maktab fanlari nomlari (`subjects` dagi `OTHER` o'rniga ko'rsatiladi). Eski backend yubormasa — bo'sh. */
  customSubjects?: string[];
};

/** `GET /school/timetable/classes/:classId`. */
export type ClassTimetable = { classId: Id; shift: TimetableShift; lessons: TimetableLessonView[]; teachers: TimetableTeacherOption[] };

/** Jadval saqlanganda dars yuklamasidagi o'zgarish (faqat `teaching.manage` egasi saqlasa; aks holda nollar). */
export type TimetableTeachingSync = { created: number; ended: number };

/** `PUT` javobi: jadval + jadvaldan tuzilgan dars yuklamasi xulosasi (eski backend yubormaydi). */
export type SavedClassTimetable = ClassTimetable & { teachingSync?: TimetableTeachingSync };

/** `PUT /school/timetable/classes/:classId` — haftani to'liq almashtiradi. */
export type TimetableInput = { lessons: TimetableLesson[] };

/** Mock: saqlangan dars + qo'lda bog'lanish (backend `teacher_staff_id`, `teacher_pinned`). */
export type TimetableStoredLesson = TimetableLesson & { teacherStaffId?: Id | null; teacherPinned?: boolean };

/** Mock baza yozuvi: sinfning haftalik jadvali. */
export type TimetableRecord = { classId: Id; lessons: TimetableStoredLesson[] };

/**
 * Dars o'rinbosari (TZ U37, P29c): sinfning `date` kungi `periodNo`-darsini `staffId` o'tadi; 1-dars bo'lsa, yo'qlamani ham u
 * oladi. `subject` — saqlangan jadvaldagi fan (dars keyin olib tashlangan bo'lsa — `null`).
 */
export type SubstitutionView = {
  id: Id;
  classId: Id;
  className: string;
  date: IsoDate;
  periodNo: number;
  subject: string | null;
  staffId: Id;
  staffName: string;
};

/** O'rinbosar tanlovi: faol o'qituvchi, sinf rahbari, rahbariyat yoki navbatchi (psixolog va buxgalter — yo'q), ism bo'yicha. */
export type SubstitutionStaffOption = { staffId: Id; fullName: string };

/** `GET /school/timetable/substitutions?classId` (`timetable.manage`): bugundan boshlab, doiradagi sinflar (max 300). */
export type SubstitutionList = { items: SubstitutionView[]; staff: SubstitutionStaffOption[] };

/** `POST /school/timetable/substitutions` tanasi. */
export type SubstitutionInput = { classId: Id; date: IsoDate; periodNo: number; staffId: Id };
