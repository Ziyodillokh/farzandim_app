// «Dars yuklamasi» (panel, TZ P14): kim qaysi sinfda qaysi fanni (qaysi guruhda) o'qitadi. Fan o'qituvchisi
// huquqlarining YAGONA manbai — shu jadval: yuklama tugasa, sinfga kirish ham yo'qoladi (`auth/staff-scope.ts`).
// Ruxsat — `teaching.manage` (direktor, administrator). Xodim formasidagi fan aniqlanmagan yuklamalar —
// `staff/teaching-sync.ts` (o'tish davri); shu yerda ularga fan belgilanadi yoki ular tugatiladi.

import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockSchoolTeaching, mirrorTeachingClasses } from '../staff/teaching-sync';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import {
  compareTeachingRows,
  endingDate,
  findDuplicate,
  isTeachingOpen,
  needsDuplicateCheck,
  openTeachingWhere,
  teachingChanges,
  TEACHING_ROLES,
  teachingAuditView,
  teachingInclude,
  TeachingKey,
  TeachingSpan,
  TeachingView,
  toTeachingView,
} from './teaching-rules';
import { teachingCreateSchema, teachingListQuerySchema, teachingMsg, teachingPatchSchema } from './teaching.schemas';

type Tx = Prisma.TransactionClient;
export type TeachingRow = Prisma.SchoolTeachingAssignmentGetPayload<{ include: typeof teachingInclude }>;

/** 409: shu xodim × sinf × fan × guruh uchun muddati kesishadigan yuklama bor (panel shu qatorni ko'rsatadi). */
export const teachingDuplicate = (duplicateId: string) =>
  new ConflictException({ code: 'TEACHING_DUPLICATE', message: 'Teaching assignment already exists', duplicateId });

/** Audit uchun fan nomi: maktab fani — nomi, lug'atdagi — kaliti. */
const subjectOf = (row: Pick<TeachingRow, 'subject' | 'customSubject'>) => row.customSubject?.name ?? row.subject;

/** Audit matni: «Xodim — sinf, fan (guruh)». Dars jadvalidan yaratilgan yuklamalar ham shu ko'rinishda. */
export const describeTeachingRow = (row: TeachingRow) =>
  `${row.staff.fullName} — ${row.class.name}, ${subjectOf(row) ?? 'fan belgilanmagan'}${row.groupName ? ` (${row.groupName})` : ''}`;

export const teachingAuditParams = (row: TeachingRow) => ({ staff: row.staff.fullName, className: row.class.name, subject: subjectOf(row) ?? '' });

@Injectable()
export class TeachingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
  ) {}

  /**
   * Ro'yxat: faqat shu maktab. Standart (`status=active`) — tugamaganlar: bugun amal qiladigan va kelgusida
   * boshlanadigan (bekor qilinganlarsiz); `all` — tugaganlari ham.
   */
  async list(actor: SchoolActor, rawQuery: unknown): Promise<TeachingView[]> {
    assertCan(actor, 'teaching.manage');
    const query = parseOrThrow(teachingListQuerySchema, rawQuery ?? {});
    const today = tashkentDay();
    const openOnly = query.status === 'active';
    const rows = await this.prisma.schoolTeachingAssignment.findMany({
      where: {
        schoolId: actor.schoolId,
        ...(query.classId && { classId: query.classId }),
        ...(query.staffId && { staffId: query.staffId }),
        ...(openOnly && openTeachingWhere(today)),
      },
      include: teachingInclude,
    });
    return rows
      .filter((row) => !openOnly || isTeachingOpen(row, today))
      .sort(compareTeachingRows)
      .map((row) => toTeachingView(row, today));
  }

  /** Yangi yuklama: xodim — shu maktabning faol fan o'qituvchisi yoki sinf rahbari; sinf — shu maktabda. */
  async create(actor: SchoolActor, input: unknown): Promise<TeachingView> {
    assertCan(actor, 'teaching.manage');
    const data = parseOrThrow(teachingCreateSchema, input);
    const today = tashkentDay();
    const startsOn = data.startsOn ?? today;
    return this.prisma.$transaction(async (tx) => {
      await lockSchoolTeaching(tx, actor.schoolId);
      const staff = await tx.schoolStaff.findFirst({
        where: { id: data.staffId, schoolId: actor.schoolId, active: true, role: { in: [...TEACHING_ROLES] } },
        select: { id: true },
      });
      if (!staff) throw invalid(`staffId: ${teachingMsg.staff}`);
      const cls = await tx.schoolClass.findFirst({ where: { id: data.classId, schoolId: actor.schoolId }, select: { id: true } });
      if (!cls) throw notFound(data.classId);
      const customSubjectId = data.customSubjectId ?? null;
      if (customSubjectId) await assertCustomSubject(tx, actor.schoolId, customSubjectId);

      const key: TeachingKey = { staffId: staff.id, classId: cls.id, subject: data.subject, customSubjectId, groupName: data.groupName };
      await assertNoDuplicate(tx, { ...key, startsOn, endsOn: null });
      const row = await tx.schoolTeachingAssignment.create({
        data: { schoolId: actor.schoolId, ...key, startsOn, createdById: actor.staffId },
        include: teachingInclude,
      });
      await mirrorTeachingClasses(tx, row.staffId, today);
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'teaching.assign',
          summary: `Dars yuklamasi berildi: ${describeTeachingRow(row)}`,
          entityId: row.id,
          after: teachingAuditView(row),
          params: teachingAuditParams(row),
        },
        tx,
      );
      return toTeachingView(row, today);
    });
  }

  /**
   * Fan / guruh / tugash sanasini o'zgartirish. Asosiy holat — eski (fan aniqlanmagan) yuklamaga fan belgilash.
   * `endsOn` berilsa — yuklama tugatiladi (`teaching.end`); boshlanishdan oldingi sana — bekor qilingan.
   */
  async update(actor: SchoolActor, id: string, input: unknown): Promise<TeachingView> {
    assertCan(actor, 'teaching.manage');
    const data = parseOrThrow(teachingPatchSchema, input ?? {});
    const today = tashkentDay();
    return this.prisma.$transaction(async (tx) => {
      await lockSchoolTeaching(tx, actor.schoolId);
      const before = await tx.schoolTeachingAssignment.findFirst({ where: { id, schoolId: actor.schoolId }, include: teachingInclude });
      if (!before) throw notFound(id);

      const changes = teachingChanges(before, data.end ? { ...data, endsOn: endingDate(before, today) } : data);
      if (Object.keys(changes).length === 0) return toTeachingView(before, today);
      if (changes.customSubjectId) await assertCustomSubject(tx, actor.schoolId, changes.customSubjectId);
      const next = { ...before, ...changes };
      if (needsDuplicateCheck(before, next)) await assertNoDuplicate(tx, next);

      const row = await tx.schoolTeachingAssignment.update({ where: { id }, data: changes, include: teachingInclude });
      await mirrorTeachingClasses(tx, row.staffId, today);
      // Tugash sanasi qo'yildi — `teaching.end`; olib tashlandi (`null`) yoki boshqa maydon — `teaching.update`.
      const endedOn = changes.endsOn ?? null;
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: endedOn ? 'teaching.end' : 'teaching.update',
          summary: endedOn ? `Dars yuklamasi tugatildi (${endedOn}): ${describeTeachingRow(row)}` : `Dars yuklamasi yangilandi: ${describeTeachingRow(row)}`,
          entityId: row.id,
          before: teachingAuditView(before),
          after: teachingAuditView(row),
          params: { ...teachingAuditParams(row), ...(endedOn ? { endsOn: endedOn } : {}) },
        },
        tx,
      );
      return toTeachingView(row, today);
    });
  }
}

/** Maktab fani shu maktabniki (boshqa maktabning fani — forma xatosi, mavjudligi oshkor qilinmaydi). */
async function assertCustomSubject(tx: Tx, schoolId: string, id: string): Promise<void> {
  const subject = await tx.schoolCustomSubject.findFirst({ where: { id, schoolId }, select: { id: true } });
  if (!subject) throw invalid('customSubjectId: errors.form.required');
}

/** Maktab yuklamalari yozuvi ketma-ket: parallel so'rovlar takror tekshiruvidan birga o'tib ketmasin. */
async function assertNoDuplicate(tx: Tx, candidate: TeachingKey & TeachingSpan & { id?: string }): Promise<void> {
  const rows = await tx.schoolTeachingAssignment.findMany({
    where: { staffId: candidate.staffId, classId: candidate.classId, subject: candidate.subject, customSubjectId: candidate.customSubjectId },
    select: { id: true, staffId: true, classId: true, subject: true, customSubjectId: true, groupName: true, startsOn: true, endsOn: true },
  });
  const duplicate = findDuplicate(candidate, rows);
  if (duplicate) throw teachingDuplicate(duplicate.id);
}
