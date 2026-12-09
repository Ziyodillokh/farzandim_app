// Parvoz Parents: «Sababli» ariza (TZ U35) — faqat O'Z guardian yozuvi orqali bog'langan farzandga (boshqasi — 404,
// mavjudligi oshkor qilinmaydi). Sanalar — o'quv kunlari, 3 orqaga … 7 oldinga; faol ariza bilan ustma-ust tushmaydi.
// Yuborilgan zahoti shu kunlarga «kelmadi» ketmaydi (cron filtri) va sinf rahbariga push.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { ACTIVE_NOTICE_STATUSES, noticeDatesError, noticeWindow } from './absence-notice-dates';
import { AbsenceNoticePushService } from './absence-notice-push.service';
import { toParentNoticeView } from './absence-notice-view';
import { absenceNoticeInputSchema, parentAbsenceQuerySchema } from './absence-notice.schemas';
import { loadHolidays } from './attendance-lookups';
import { AttendanceClock } from './attendance-time';
import { studentName } from './attendance-view';

/** Ota-ona ro'yxati chegarasi (eng yangilari). */
const PARENT_LIST_LIMIT = 50;
/** Bir o'quvchiga sutkada yuboriladigan arizalar (rad etilgandan keyin qayta yuborish — cheklangan). */
export const ABSENCE_NOTICE_DAILY_LIMIT = 10;
const DAY_MS = 86_400_000;

@Injectable()
export class AbsenceNoticeParentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly pushes: AbsenceNoticePushService,
  ) {}

  async create(userId: string, body: unknown) {
    const data = parseOrThrow(absenceNoticeInputSchema, body ?? {});
    const fromDate = data.fromDate;
    const toDate = data.toDate ?? data.fromDate;
    const now = this.clock.now();
    const { guardian, student } = await this.linked(userId, data.studentId);
    if (!student.classId) throw conflict('NO_CLASS');
    const shift = student.class?.shift;
    const holidays = await loadHolidays(this.prisma, student.schoolId);
    const datesError = noticeDatesError(fromDate, toDate, noticeWindow(tashkentDay(now), shift, holidays), shift, holidays);
    if (datesError) throw invalid(datesError);
    const name = studentName(student);
    const notice = await this.prisma.$transaction(async (tx) => {
      // Bir o'quvchiga parallel arizalar navbat bilan (ustma-ust tekshiruvi poygasiz).
      await tx.$queryRaw`SELECT id FROM school_students WHERE id = ${student.id} FOR UPDATE`;
      const overlap = await tx.schoolAbsenceNotice.findFirst({
        where: { studentId: student.id, status: { in: [...ACTIVE_NOTICE_STATUSES] }, fromDate: { lte: toDate }, toDate: { gte: fromDate } },
        select: { id: true },
      });
      if (overlap) throw conflict('OVERLAP', { noticeId: overlap.id });
      const recent = await tx.schoolAbsenceNotice.count({ where: { studentId: student.id, submittedAt: { gte: new Date(now.getTime() - DAY_MS) } } });
      if (recent >= ABSENCE_NOTICE_DAILY_LIMIT) throw conflict('TOO_MANY');
      const created = await tx.schoolAbsenceNotice.create({
        data: {
          schoolId: student.schoolId,
          studentId: student.id,
          classId: student.classId,
          fromDate,
          toDate,
          reason: data.reason,
          note: data.note,
          submittedAt: now,
          submittedByUserId: userId,
          submittedByGuardianId: guardian.id,
        },
      });
      const dates = fromDate === toDate ? fromDate : `${fromDate} — ${toDate}`;
      // Ota-ona amali — xodim emas; izoh jurnalga yozilmaydi.
      await this.audit.writeExternal(
        student.schoolId,
        guardian.fullName,
        { module: 'ATTENDANCE', action: 'absenceNotice.create', summary: `${name} — ${dates}`, entityId: created.id, params: { name, dates } },
        tx,
      );
      return created;
    });
    await this.pushes.submitted(notice);
    return toParentNoticeView(notice, { studentName: name, className: student.class?.name ?? '', userId });
  }

  /** Bog'langan farzandlar arizalari va holat tarixi (eng yangisi birinchi); `studentId` — bittasi. */
  async list(userId: string, query: unknown) {
    const { studentId } = parseOrThrow(parentAbsenceQuerySchema, query ?? {});
    const links = await this.prisma.schoolStudentGuardian.findMany({
      where: { guardian: { userId, linkStatus: 'LINKED' }, ...(studentId && { studentId }) },
      select: { student: { select: { id: true, firstName: true, lastName: true, class: { select: { name: true } } } } },
    });
    if (studentId && links.length === 0) throw notFound(studentId);
    if (links.length === 0) return [];
    const studentOf = new Map(links.map(({ student }) => [student.id, student]));
    const rows = await this.prisma.schoolAbsenceNotice.findMany({
      where: { studentId: { in: [...studentOf.keys()] } },
      orderBy: { submittedAt: 'desc' },
      take: PARENT_LIST_LIMIT,
    });
    return rows.map((row) => {
      const s = studentOf.get(row.studentId);
      return toParentNoticeView(row, { studentName: s ? studentName(s) : '—', className: s?.class?.name ?? '', userId });
    });
  }

  /** Ota-onaning o'z guardian yozuvi orqali bog'langan (arxivlanmagan) o'quvchisi — sinf smenasi bilan. */
  private async linked(userId: string, studentId: string) {
    const link = await this.prisma.schoolStudentGuardian.findFirst({
      where: { studentId, guardian: { userId, linkStatus: 'LINKED' }, student: { archived: false } },
      include: {
        guardian: { select: { id: true, fullName: true } },
        student: { include: { class: { include: { shift: { select: { weekdays: true } } } } } },
      },
      orderBy: { guardian: { createdAt: 'asc' } },
    });
    if (!link) throw notFound(studentId);
    return link;
  }
}
