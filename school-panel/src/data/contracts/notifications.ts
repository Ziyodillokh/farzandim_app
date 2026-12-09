import type { Localized } from './assessments';
import type { Id, IsoDateTime } from './common';
import type { RoleKey } from './people';

/** Saqlanadigan xodim bildirishnomalari (qolganlari jadvallardan hisoblanadi). */
/**
 * DATA_DELETION_REQUEST — bola ma'lumotlarini o'chirishni so'radi (faqat direktor/admin).
 * Kirish (5-bosqich): CHILD_RECOVERY_REQUEST — bola parol tiklashni so'radi (`students.manage` egalari); LINK_REVIEW — bola maktab
 * kodini kiritdi, ulanishni tekshirish kerak; LINK_CORRECTION — bola maktab/sinf noto'g'ri deb bildirdi (`guardians.link` egalari:
 * direktor, admin, o'quvchi sinfining sinf rahbari). Hammasida params: studentName, className.
 * STAFF_DELETION_REQUEST — xodim o'z hisobini o'chirishni so'radi (TZ U08; xodimlarni boshqaruvchiga). params: name.
 * TEACHER_DATA_ISSUE — o'qituvchi jadval / dars yuklamasidagi xatoni bildirdi (TZ U11; `teaching.manage` egalariga, kuniga
 * bitta yozuv). params: name, className (maktab bo'yicha — bo'sh), issue (`TeacherDataIssue`), note; izoh — `subject`.
 * STAFF_ANNOUNCEMENT — rahbar e'loni xodimlarga (TZ U56; «Parvoz Ustoz» rahbar rejimidan): faqat oluvchilarga (`staffIds`),
 * sinfsiz. params: title, body, byName, urgent (1 — shoshilinch, 0 — oddiy); sarlavha — `subject`.
 */
export type StaffNotificationKind =
  | 'SAFETY_SIGNAL'
  | 'TEST_COMPLETED'
  | 'DATA_DELETION_REQUEST'
  | 'CHILD_RECOVERY_REQUEST'
  | 'LINK_REVIEW'
  | 'LINK_CORRECTION'
  | 'GUARDIAN_REVIEW'
  | 'STAFF_DELETION_REQUEST'
  | 'TEACHER_DATA_ISSUE'
  | 'STAFF_ANNOUNCEMENT';
/** O'qituvchi bildirgan ma'lumot xatosi turi (backend `DATA_ISSUE_KINDS`). */
export const TEACHER_DATA_ISSUES = ['LESSON_MISSING', 'ASSIGNMENT_WITHOUT_LESSONS', 'OTHER'] as const;
export type TeacherDataIssue = (typeof TEACHER_DATA_ISSUES)[number];
export type StaffNotification = {
  id: Id;
  kind: StaffNotificationKind;
  at: IsoDateTime;
  roles: RoleKey[];
  /**
   * Bo'sh emas bo'lsa — FAQAT shu xodimlarga (yozuv yaratilganda belgilanadi; rol sharti ham saqlanadi). Yo'q yoki bo'sh —
   * `roles` bo'yicha. Kirish bildirishnomalari (`CHILD_RECOVERY_REQUEST`, `LINK_*`) uchun: ish qila oladigan xodimlar.
   */
  staffIds?: Id[];
  /** null — butun maktab; aks holda shu sinflar doirasidagilarga. */
  classIds: Id[] | null;
  /** SAFETY_SIGNAL — bo'sh: ism, sinf yoki matn YO'Q. */
  params: Record<string, string | number>;
  subject: Localized | null;
  href: string | null;
};
export type NotificationKind =
  | StaffNotificationKind
  | 'EARLY_EXIT_PENDING'
  | 'VERIFICATION_OPEN'
  | 'CARE_NEW'
  | 'CARE_URGENT'
  | 'MESSAGE_SENT'
  | 'EMERGENCY'
  | 'PARENT_MESSAGE'
  /** Dars vaqtida karta bilan maktabdan chiqdi / qaytdi (params: studentName, className, time). */
  | 'STUDENT_STEPPED_OUT'
  | 'STUDENT_RETURNED'
  /**
   * «Darsda yo'q» (TZ P29c): o'quvchi maktabga kirgan, lekin 1-dars yo'qlamasida yo'q — ochiq ziddiyat, hal bo'lganda lentadan
   * yo'qoladi. params: studentName, className, time; href `/attendance`.
   */
  | 'STUDENT_NOT_IN_CLASS';
export type NotificationTone = 'destructive' | 'warning' | 'info' | 'success';
export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  at: IsoDateTime;
  tone: NotificationTone;
  params: Record<string, string | number>;
  subject: Localized | null;
  href: string | null;
  /** O'qilganmi — serverda, panel va «Parvoz Ustoz» ilovasi uchun umumiy (TZ U44). Yo'q — o'qilmagan. */
  read?: boolean;
};
/** O'qildi deb belgilash uchun: lentadagi `id` va `at` (joyida yangilangan bildirishnoma yangi `at` bilan yana o'qilmagan). */
export type NotificationReadRef = Pick<NotificationItem, 'id' | 'at'>;
export type OpenRequests = { earlyExits: number; verifications: number | null; total: number; href: string };
