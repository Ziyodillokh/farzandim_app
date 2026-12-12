// Sinf dars jadvali — xodim tomoni. Ko'rish: `classes.view` (sinf doirasida);
// o'zgartirish: `timetable.manage` — butun haftani atomik almashtiradi.
// Darsning o'qituvchisi (TZ P16): o'qishda faol dars yuklamalaridan aniqlanadi (`lesson-teacher.ts`); `teaching.manage`
// egasi qo'lda bog'lashi mumkin — bu bog'lanish haftalik saqlashda shu katakda (fan o'zgarmagan bo'lsa) qoladi.
// Haftalik saqlashda katakning o'qituvchisi aniq (`teacherStaffId`) yuborilishi mumkin: `teaching.manage` egasi saqlasa,
// sinfning dars yuklamasi shu tanlovlarga moslanadi (`timetable-teaching-apply.ts`); sinf rahbari esa faqat sinfda
// allaqachon dars beradigan o'qituvchini tanlay oladi (jadval huquq bermaydi).

import { Injectable } from '@nestjs/common';
import { Prisma, SchoolClass, SchoolShift, SchoolTimetableLesson } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { actorCan, assertCan, assertClassInScope, SchoolActor } from '../auth/school-actor';
import { compareUz } from '../common/list-query';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { lockSchoolTeaching } from '../staff/teaching-sync';
import { toShiftView } from '../structure/school-info.service';
import { TEACHING_ROLES } from '../teaching/teaching-rules';
import { normalizeText, resolveLessonTeacher, TeachingCandidate } from './lesson-teacher';
import { teachingCandidatesOf } from './teaching-candidates';
import { NO_TEACHING_SYNC, syncTeachingFromTimetable } from './timetable-teaching-apply';
import { assertLessonsFitShift, normalizeSubject, parsePeriods } from './timetable-rules';
import { LessonInput, lessonTeacherInputSchema, timetableInputSchema } from './timetable.schemas';

type ClassWithShift = SchoolClass & { shift: SchoolShift };

/** Katakdagi o'qituvchini tanlab bo'lmaydi (boshqa maktab, faol emas yoki — sinf rahbari uchun — shu sinfda yuklamasi yo'q). */
export const INVALID_TEACHER = 'errors.form.invalidTeacher';

/** Jurnal uchun: saqlangan qator (avtomatik tanlov emas). */
const toAuditView = (l: SchoolTimetableLesson) => ({
  id: l.id,
  weekday: l.weekday,
  periodNo: l.periodNo,
  subject: l.subject,
  room: l.room,
  teacherName: l.teacherName,
  teacherStaffId: l.teacherStaffId,
  teacherPinned: l.teacherPinned,
});

const toLessonView = (l: SchoolTimetableLesson, candidates: readonly TeachingCandidate[]) => {
  const teacher = resolveLessonTeacher(l, candidates);
  // Bog'lanish AMALDA: «o'qituvchisiz» yoki yuklamasi faol xodimga. Yuklamasi tugagan xodimga bog'lanish e'tiborsiz
  // (o'qituvchi avtomatik) — ko'rinishda `false`, aks holda panel uni ataylab «o'qituvchisiz» deb ko'rsatardi.
  const pinInEffect = l.teacherPinned && (l.teacherStaffId === null || candidates.some((c) => c.staffId === l.teacherStaffId));
  const name = teacher ? candidates.find((c) => c.staffId === teacher.staffId)?.fullName ?? null : null;
  return {
    id: l.id,
    weekday: l.weekday,
    periodNo: l.periodNo,
    subject: l.subject,
    room: l.room,
    teacherName: l.teacherName,
    /** Aniqlangan o'qituvchi (`null` — belgilanmagan yoki bir ma'noli emas). */
    teacher: teacher && name ? { staffId: teacher.staffId, fullName: name, source: teacher.source } : null,
    teacherPinned: pinInEffect,
  };
};

const byDayAndPeriod = (a: SchoolTimetableLesson, b: SchoolTimetableLesson) =>
  a.weekday - b.weekday || a.periodNo - b.periodNo;

const slotKey = (l: { weekday: number; periodNo: number }) => `${l.weekday}:${l.periodNo}`;

/**
 * Sinf o'qituvchilari (qo'lda bog'lash tanlovi uchun): har xodim bir marta, barcha fanlari bilan, ism bo'yicha.
 * `customSubjects` — maktabning o'z fanlari nomlari (`subjects` da ular `OTHER` bo'lib turadi).
 */
const teacherOptions = (candidates: readonly TeachingCandidate[]) => {
  const staffIds = [...new Set(candidates.map((c) => c.staffId))];
  return staffIds
    .map((staffId) => {
      const rows = candidates.filter((c) => c.staffId === staffId);
      const subjects = [...new Set(rows.flatMap((c) => (c.subject ? [c.subject] : [])))].sort();
      const customSubjects = [...new Set(rows.flatMap((c) => (c.customName ? [c.customName] : [])))].sort(compareUz);
      return { staffId, fullName: rows[0].fullName, subjects, customSubjects };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName) || a.staffId.localeCompare(b.staffId));
};

@Injectable()
export class TimetableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
  ) {}

  async get(actor: SchoolActor, classId: string) {
    assertCan(actor, 'classes.view');
    const cls = await this.findClass(actor, classId);
    assertClassInScope(actor, 'classes.view', classId);
    return this.view(cls, await this.lessonsOf(this.prisma, classId));
  }

  /**
   * Sinfning butun haftasini almashtirish (bo'sh ro'yxat — jadvalni tozalaydi). Javob — jadval ko'rinishi va
   * `teachingSync` (jadvaldan qo'shilgan / tugatilgan dars yuklamalari soni; sinf rahbari uchun — nol).
   */
  async replace(actor: SchoolActor, classId: string, body: unknown) {
    assertCan(actor, 'timetable.manage');
    const { lessons } = parseOrThrow(timetableInputSchema, body ?? {});
    const cls = await this.findClass(actor, classId);
    assertClassInScope(actor, 'timetable.manage', classId);
    const normalized = lessons.map((l) => ({ ...l, subject: normalizeSubject(l.subject) }));
    assertLessonsFitShift(normalized, { weekdays: cls.shift.weekdays, periods: parsePeriods(cls.shift.periods) });
    const canSync = actorCan(actor, 'teaching.manage');
    const today = tashkentDay();
    const { saved, teachingSync } = await this.prisma.$transaction(async (tx) => {
      // Ikki xodim bir vaqtda saqlasa — navbat bilan (unikal cheklov to'qnashuvisiz).
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`timetable:${classId}`}, 0))`;
      // Yuklama sahifasi va xodim formasi bilan bir navbatda (jadval qulfidan keyin — teskari tartib hech qayerda yo'q).
      if (canSync) await lockSchoolTeaching(tx, actor.schoolId);
      await this.assertTeachers(tx, actor, classId, normalized, canSync, today);
      const before = await this.lessonsOf(tx, classId);
      // Qo'lda bog'langan o'qituvchi shu katakda, fan o'zgarmagan bo'lsa, saqlanadi (panel uni yubormaydi).
      const pins = new Map(before.filter((l) => l.teacherPinned).map((l) => [slotKey(l), l]));
      await tx.schoolTimetableLesson.deleteMany({ where: { classId } });
      await tx.schoolTimetableLesson.createMany({
        data: normalized.map((l) => this.row(actor.schoolId, classId, l, pins.get(slotKey(l)))),
      });
      const after = await this.lessonsOf(tx, classId);
      await this.audit.write(
        actor,
        {
          module: 'CLASSES',
          action: 'timetable.replace',
          summary: `${cls.name}: dars jadvali yangilandi (${after.length} dars)`,
          entityId: classId,
          before: before.map(toAuditView),
          after: after.map(toAuditView),
          params: { name: cls.name, count: after.length },
        },
        tx,
      );
      const teachingSync = canSync
        ? await syncTeachingFromTimetable(
            tx,
            this.audit,
            actor,
            cls,
            normalized.map((l) => ({ subject: l.subject, teacherStaffId: typeof l.teacherStaffId === 'string' ? l.teacherStaffId : null })),
            today,
          )
        : NO_TEACHING_SYNC;
      return { saved: after, teachingSync };
    });
    return { ...(await this.view(cls, saved)), teachingSync };
  }

  /**
   * Aniq tanlangan o'qituvchilar: `teaching.manage` egasi uchun — maktabning faol fan o'qituvchisi yoki sinf rahbari
   * (yuklama jadvaldan beriladi); qolganlar uchun — shu sinfda faol dars yuklamasi borlar. Xato — katak yo'li bilan
   * (`lessons.N.teacherStaffId`), panel uni katakka bog'laydi.
   */
  private async assertTeachers(
    tx: Prisma.TransactionClient,
    actor: SchoolActor,
    classId: string,
    lessons: readonly LessonInput[],
    canSync: boolean,
    today: string,
  ): Promise<void> {
    const ids = [...new Set(lessons.flatMap((l) => (typeof l.teacherStaffId === 'string' ? [l.teacherStaffId] : [])))];
    if (ids.length === 0) return;
    const allowed = canSync
      ? (
          await tx.schoolStaff.findMany({
            where: { id: { in: ids }, schoolId: actor.schoolId, active: true, anonymizedAt: null, role: { in: [...TEACHING_ROLES] } },
            select: { id: true },
          })
        ).map((s) => s.id)
      : ((await teachingCandidatesOf(tx, actor.schoolId, [classId], today)).get(classId) ?? []).map((c) => c.staffId);
    const known = new Set(allowed);
    const errors = lessons.flatMap((l, index) =>
      typeof l.teacherStaffId === 'string' && !known.has(l.teacherStaffId) ? [`lessons.${index}.teacherStaffId: ${INVALID_TEACHER}`] : [],
    );
    if (errors.length > 0) throw invalid(errors.join('; '));
  }

  /** Darsning o'qituvchisini qo'lda bog'lash yoki avtomatikka qaytarish (TZ P16). */
  async pinTeacher(actor: SchoolActor, lessonId: string, body: unknown) {
    assertCan(actor, 'teaching.manage');
    const input = parseOrThrow(lessonTeacherInputSchema, body ?? {});
    const found = await this.prisma.schoolTimetableLesson.findFirst({
      where: { id: lessonId, schoolId: actor.schoolId },
      select: { classId: true },
    });
    if (!found) throw notFound(lessonId);
    assertClassInScope(actor, 'teaching.manage', found.classId);
    const staffId = input.mode === 'PINNED' ? input.staffId : null;
    const { row: updated, candidates } = await this.prisma.$transaction(async (tx) => {
      // Haftalik saqlash bilan bir navbatda: dars o'chirilib qayta yaratilayotgan bo'lsa — kutamiz, keyin qayta o'qiymiz.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`timetable:${found.classId}`}, 0))`;
      const lesson = await tx.schoolTimetableLesson.findFirst({
        where: { id: lessonId, schoolId: actor.schoolId },
        include: { class: true },
      });
      if (!lesson) throw notFound(lessonId);
      const candidates = (await teachingCandidatesOf(tx, actor.schoolId, [lesson.classId])).get(lesson.classId) ?? [];
      // Jadval huquq bermaydi: faqat shu sinfda faol dars yuklamasi bor o'qituvchiga bog'lanadi.
      if (staffId !== null && !candidates.some((c) => c.staffId === staffId)) {
        throw conflict('timetable.teacher: staff has no active teaching assignment in this class');
      }
      const row = await tx.schoolTimetableLesson.update({
        where: { id: lesson.id },
        data: { teacherPinned: input.mode === 'PINNED', teacherStaffId: staffId },
      });
      const teacherName = staffId ? candidates.find((c) => c.staffId === staffId)?.fullName : undefined;
      await this.audit.write(
        actor,
        {
          module: 'CLASSES',
          action: 'timetable.teacher',
          summary:
            input.mode === 'AUTO'
              ? `${lesson.class.name}: dars o'qituvchisi avtomatik tanlovga qaytarildi`
              : `${lesson.class.name}: dars o'qituvchisi — ${teacherName ?? "yo'q"}`,
          entityId: lesson.id,
          before: toAuditView(lesson),
          after: toAuditView(row),
          params: { name: lesson.class.name, weekday: lesson.weekday, periodNo: lesson.periodNo },
        },
        tx,
      );
      return { row, candidates };
    });
    return toLessonView(updated, candidates);
  }

  private row(
    schoolId: string,
    classId: string,
    l: LessonInput,
    pin: SchoolTimetableLesson | undefined,
  ): Prisma.SchoolTimetableLessonCreateManyInput {
    // Aniq tanlov (`teacherStaffId` yuborilgan): id — bog'langan, `null` — bog'lanmagan (avtomatik).
    if (l.teacherStaffId !== undefined) {
      return {
        schoolId,
        classId,
        weekday: l.weekday,
        periodNo: l.periodNo,
        subject: l.subject,
        room: l.room,
        teacherName: l.teacherName,
        teacherPinned: l.teacherStaffId !== null,
        teacherStaffId: l.teacherStaffId,
      };
    }
    // Eski tartib. Ikkala fan ham `normalizeSubject` dan o'tgan; `normalizeText` qo'shimcha tutuq belgilarini tenglashtiradi
    // («Oʻzbek tili» = «O'zbek tili») — bog'lanish qoladi, yangi yozilishi saqlanadi.
    const keepPin = pin !== undefined && normalizeText(pin.subject) === normalizeText(l.subject);
    return {
      schoolId,
      classId,
      weekday: l.weekday,
      periodNo: l.periodNo,
      subject: l.subject,
      room: l.room,
      teacherName: l.teacherName,
      teacherPinned: keepPin,
      teacherStaffId: keepPin ? pin.teacherStaffId : null,
    };
  }

  private async findClass(actor: SchoolActor, classId: string): Promise<ClassWithShift> {
    const cls = await this.prisma.schoolClass.findFirst({
      where: { id: classId, schoolId: actor.schoolId },
      include: { shift: true },
    });
    if (!cls) throw notFound(classId);
    return cls;
  }

  private async lessonsOf(db: Prisma.TransactionClient | PrismaService, classId: string) {
    const rows = await db.schoolTimetableLesson.findMany({ where: { classId } });
    return [...rows].sort(byDayAndPeriod);
  }

  private async view(cls: ClassWithShift, lessons: readonly SchoolTimetableLesson[]) {
    const candidates = (await teachingCandidatesOf(this.prisma, cls.schoolId, [cls.id])).get(cls.id) ?? [];
    return {
      classId: cls.id,
      shift: toShiftView(cls.shift),
      lessons: lessons.map((l) => toLessonView(l, candidates)),
      teachers: teacherOptions(candidates),
    };
  }
}
