// «Sababli» ariza pushlari (TZ U35). Yuborilganda — sinf rahbariga `ABSENCE_NOTICE`, `NOW` (dars boshlanishidan oldin
// ko'rsin; sokin soatlarni dispetcher baribir hisobga oladi). Qaror qilinganda — hali yuborilmagan xodim pushi olib
// tashlanadi va ota-onalarga qaror pushi ketadi (ariza PENDING dan bir marta chiqadi — bitta push). Push xatosi arizani
// buzmaydi (faqat jurnalga).

import { Injectable, Logger } from '@nestjs/common';
import { SchoolAbsenceNotice } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { FcmService } from '../../common/fcm/fcm.service';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { absenceDatesLabel, absenceDecisionPushText } from './absence-notice.i18n';
import { homeroomStaffOf } from './attendance-lookups';
import { AttendanceNotifyService } from './attendance-notify.service';

type NoticeRef = Pick<SchoolAbsenceNotice, 'id' | 'schoolId' | 'classId'>;

const dedupeKey = (id: string) => `ABSENCE_NOTICE:${id}`;

@Injectable()
export class AbsenceNoticePushService {
  private readonly logger = new Logger(AbsenceNoticePushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: StaffPushQueueService,
    private readonly notify: AttendanceNotifyService,
    private readonly fcm: FcmService,
  ) {}

  /** Yangi ariza → sinf rahbariga (sinf rahbarisiz sinf — push yo'q, panel ro'yxatida baribir ko'rinadi). */
  async submitted(notice: NoticeRef): Promise<void> {
    try {
      const homeroom = await homeroomStaffOf(this.prisma, notice.classId);
      if (!homeroom) return;
      await this.queue.enqueue({
        schoolId: notice.schoolId,
        staffId: homeroom,
        kind: 'ABSENCE_NOTICE',
        urgency: 'NOW',
        classId: notice.classId,
        dedupeKey: dedupeKey(notice.id),
        data: { absenceNoticeId: notice.id },
      });
    } catch (err) {
      this.logger.warn(`sababli ariza pushi navbatga qo'yilmadi (${notice.id}): ${String(err)}`);
    }
  }

  /** Qaror: xodim pushini bekor qilish va ota-onalarga xabar. Yuborilgan ota-ona pushlari soni. */
  async decided(notice: SchoolAbsenceNotice): Promise<number> {
    await this.cancelStaffPush(notice);
    if (notice.status === 'PENDING') return 0;
    try {
      const student = await this.prisma.schoolStudent.findUnique({ where: { id: notice.studentId }, select: { firstName: true } });
      if (!student) return 0;
      const decision = notice.status;
      const dates = absenceDatesLabel(notice.fromDate, notice.toDate);
      const data = { type: 'school_absence_notice', status: decision, noticeId: notice.id, studentId: notice.studentId };
      let sent = 0;
      for (const target of await this.notify.targets(notice.studentId)) {
        const lang = await this.fcm.getUserLang(target.userId);
        const text = absenceDecisionPushText(lang, decision, { name: student.firstName, dates });
        const result = await this.fcm.sendPushToUser(target.userId, { ...text, data });
        if (result.sent > 0) sent += 1;
      }
      return sent;
    } catch (err) {
      this.logger.warn(`sababli ariza qarori xabari yuborilmadi (${notice.id}): ${String(err)}`);
      return 0;
    }
  }

  private async cancelStaffPush(notice: NoticeRef): Promise<void> {
    try {
      const homeroom = await homeroomStaffOf(this.prisma, notice.classId);
      if (homeroom) await this.queue.cancel({ staffId: homeroom, dedupeKey: dedupeKey(notice.id) });
    } catch (err) {
      this.logger.warn(`sababli ariza pushini bekor qilish (${notice.id}): ${String(err)}`);
    }
  }
}
