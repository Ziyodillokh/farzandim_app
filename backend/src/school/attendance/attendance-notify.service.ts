// Ota-onaga davomat push'lari (Parvoz Parents). Har xabar — o'quvchining
// ilovaga ulangan BARCHA ota-onalariga (`SchoolGuardian.userId`). Takrorlanmaslik:
// `SchoolParentNotice` (o'quvchi + kun + tur + ota-ona — unikal) yozuvi push'dan
// OLDIN yaratiladi; qayta urinish / parallel so'rov / cron qayta ishga tushishi
// ikkinchi push bermaydi. Push xatosi so'rovni buzmaydi (log + davom).

import { Injectable, Logger } from '@nestjs/common';
import { AttendanceStatus, EarlyExitRejectReason, ParentNoticeKind, Prisma, SchoolParentNotice } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { FcmService } from '../../common/fcm/fcm.service';
import { isUniqueViolation } from './attendance-lookups';
import { NotifLang } from '../../common/i18n/notification-i18n';
import { addDays } from '../../common/time/tashkent';
import { PAYMENT_NOTICE_DAYS, paymentDueLine } from '../comms/payment-due';
import { coveringWhere } from './absence-notice-dates';
import { tashkentHhmm } from './attendance-time';
import { AttendancePushKey, attendancePushText, earlyExitRejectText } from './attendance.i18n';

interface PaymentDue {
  id: string;
  nextDate: string;
}

export interface ParentTarget {
  guardianId: string;
  userId: string;
}

export interface AttendanceNotice {
  schoolId: string;
  studentId: string;
  date: string;
  kind: ParentNoticeKind;
  push: AttendancePushKey;
  time: string;
}

export interface DecisionNotice {
  schoolId: string;
  studentId: string;
  date: string;
  requestId: string;
  approved: boolean;
  /** Rad etishning tayyor sababi — ota-onaga matnning ikkinchi qatori (TZ U32). */
  rejectReason?: EarlyExitRejectReason | null;
  time: string;
  /** Tasdiq bugungi kun uchun — jurnalga EARLY_EXIT xabari ham yoziladi (panel kabi). */
  logEarlyExit: boolean;
}

/** Holat → push matni (EXCUSED — xabar yo'q). */
export function pushKeyForStatus(status: AttendanceStatus): AttendancePushKey | null {
  const keys: Record<AttendanceStatus, AttendancePushKey | null> = {
    PRESENT: 'arrived',
    LATE: 'late',
    ABSENT: 'absent',
    LEFT_EARLY: 'leftEarly',
    EXCUSED: null,
  };
  return keys[status];
}

/** Yetkazilmagan xabar shu muddat ichida qayta yuboriladi (eskisi o'z ma'nosini yo'qotadi). */
const RETRY_WINDOW_MS = 2 * 3_600_000;
const RETRY_BATCH = 200;

@Injectable()
export class AttendanceNotifyService {
  private readonly logger = new Logger(AttendanceNotifyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcm: FcmService,
  ) {}

  /** O'quvchining ilovaga ulangan ota-onalari bormi (yozuvdagi `parentNotified` uchun). */
  async hasParentUsers(db: Prisma.TransactionClient | PrismaService, studentId: string): Promise<boolean> {
    const count = await db.schoolStudentGuardian.count({
      where: { studentId, guardian: { userId: { not: null }, linkStatus: 'LINKED' } },
    });
    return count > 0;
  }

  /** Davomat xabari — har ota-onaga kun + tur bo'yicha bir marta. Yuborilganlar soni. */
  async notifyAttendance(notice: AttendanceNotice): Promise<number> {
    try {
      const name = await this.firstName(notice.studentId);
      if (name === null) return 0;
      const data = { type: 'school_attendance', kind: notice.kind, studentId: notice.studentId, date: notice.date };
      // «Keldi» xabari ostida — shu ota-onaning to'lov sanasi yaqin yoki o'tib ketgan bo'lsa (ilovada «To'lov qilish»).
      const dues = notice.kind === 'ARRIVED' ? await this.paymentsDue(notice.studentId, notice.date) : new Map<string, PaymentDue>();
      let sent = 0;
      for (const target of await this.targets(notice.studentId)) {
        const row = await this.claim(notice, notice.kind, target.guardianId);
        if (!row) continue;
        const due = dues.get(target.guardianId);
        const delivered = due
          ? await this.push(
              target.userId,
              notice.push,
              { name, time: notice.time },
              { ...data, paymentReminderId: due.id, paymentDue: due.nextDate },
              (lang) => paymentDueLine(lang, notice.date, due.nextDate),
            )
          : await this.push(target.userId, notice.push, { name, time: notice.time }, data);
        if (delivered) await this.markDelivered(row.id);
        sent += 1;
      }
      return sent;
    } catch (err) {
      this.logger.warn(`davomat xabari yuborilmadi: ${String(err)}`);
      return 0;
    }
  }

  /**
   * Kun davomidagi chiqish / qaytish (karta): har harakat bitta tegishdan bir marta keladi, shuning uchun kunlik
   * «bir marta» cheklovi (`SchoolParentNotice`) qo'llanmaydi — har ota-onaga to'g'ridan-to'g'ri push.
   */
  async notifyMovement(notice: { studentId: string; date: string; time: string; push: Extract<AttendancePushKey, 'steppedOut' | 'returned' | 'left'> }): Promise<number> {
    try {
      const name = await this.firstName(notice.studentId);
      if (name === null) return 0;
      const kind = notice.push === 'returned' ? 'ARRIVED' : 'LEFT';
      const data = { type: 'school_attendance', kind, movement: notice.push, studentId: notice.studentId, date: notice.date };
      let sent = 0;
      for (const target of await this.targets(notice.studentId)) {
        if (await this.push(target.userId, notice.push, { name, time: notice.time }, data)) sent += 1;
      }
      return sent;
    } catch (err) {
      this.logger.warn(`harakat xabari yuborilmadi: ${String(err)}`);
      return 0;
    }
  }

  /**
   * Maktab kartasi bloklandi (panel yoki rahbar telefoni, D15): ilovaga ulangan har ota-onaga bir push (SMS yo'q).
   * Har bloklash — bitta holat o'zgarishi (faol kartagina bloklanadi), shuning uchun kunlik cheklov kerak emas.
   */
  async notifyCardBlocked(notice: { studentId: string; reason: 'LOST' | 'BLOCKED'; at: Date }): Promise<number> {
    try {
      const name = await this.firstName(notice.studentId);
      if (name === null) return 0;
      const key: AttendancePushKey = notice.reason === 'LOST' ? 'cardLost' : 'cardBlocked';
      const data = { type: 'school_card', studentId: notice.studentId, status: notice.reason };
      let sent = 0;
      for (const target of await this.targets(notice.studentId)) {
        if (await this.push(target.userId, key, { name, time: tashkentHhmm(notice.at) }, data)) sent += 1;
      }
      return sent;
    } catch (err) {
      this.logger.warn(`karta bloklash xabari yuborilmadi: ${String(err)}`);
      return 0;
    }
  }

  /**
   * «Darsda yo'q» (TZ Q03): 1-dars yo'qlamasidagi ziddiyat 15 daqiqada hal bo'lmadi — har ota-onaga bitta push
   * (`time` — maktabga kirgan payti). Takrorni chaqiruvchi to'sadi (`parentNotifiedAt`). `SENT` — kamida bittasiga
   * yetkazildi; `NONE` — oluvchi yo'q (ilovada ota-ona yoki telefon yo'q); `FAILED` — yuborib bo'lmadi (chaqiruvchi qayta
   * urinadi).
   */
  async notifyNotInClass(notice: { studentId: string; date: string; time: string }): Promise<'SENT' | 'NONE' | 'FAILED'> {
    try {
      const name = await this.firstName(notice.studentId);
      if (name === null) return 'NONE';
      const data = { type: 'school_attendance', kind: 'NOT_IN_CLASS', studentId: notice.studentId, date: notice.date };
      let delivered = 0;
      let failed = 0;
      for (const target of await this.targets(notice.studentId)) {
        try {
          const text = attendancePushText(await this.fcm.getUserLang(target.userId), 'notInClass', { name, time: notice.time });
          const result = await this.fcm.sendPushToUser(target.userId, { ...text, data });
          if (result.sent > 0) delivered += 1;
          else if (result.failed > 0) failed += 1;
        } catch (err) {
          failed += 1;
          this.logger.warn(`«darsda yo'q» push xatosi: ${String(err)}`);
        }
      }
      return delivered > 0 ? 'SENT' : failed > 0 ? 'FAILED' : 'NONE';
    } catch (err) {
      this.logger.warn(`«darsda yo'q» xabari yuborilmadi: ${String(err)}`);
      return 'FAILED';
    }
  }

  /** Erta ketish qarori — so'rov PENDING holatidan faqat bir marta chiqadi, shuning uchun bir push. */
  async notifyDecision(notice: DecisionNotice): Promise<number> {
    try {
      const name = await this.firstName(notice.studentId);
      if (name === null) return 0;
      const status = notice.approved ? 'APPROVED' : 'REJECTED';
      const data = { type: 'school_early_exit', status, requestId: notice.requestId, studentId: notice.studentId };
      const key: AttendancePushKey = notice.approved ? 'earlyExitApproved' : 'earlyExitRejected';
      const reason = notice.rejectReason;
      const reasonLine = reason ? (lang: NotifLang) => earlyExitRejectText(lang, reason) : undefined;
      let sent = 0;
      for (const target of await this.targets(notice.studentId)) {
        const row = notice.approved && notice.logEarlyExit ? await this.claim(notice, 'EARLY_EXIT', target.guardianId) : null;
        const delivered = await this.push(target.userId, key, { name, time: notice.time }, data, reasonLine);
        if (row && delivered) await this.markDelivered(row.id);
        sent += 1;
      }
      return sent;
    } catch (err) {
      this.logger.warn(`erta ketish qarori xabari yuborilmadi: ${String(err)}`);
      return 0;
    }
  }

  /**
   * Yetkazilmay qolgan davomat xabarlari (FCM xatosi / uzilish) — so'nggi 2 soat
   * ichidagilari qayta yuboriladi; yetkazilgani belgilanadi (takror push yo'q).
   */
  async retryUndelivered(now: Date): Promise<number> {
    const rows = await this.prisma.schoolParentNotice.findMany({
      where: { delivered: false, kind: { in: ['ARRIVED', 'LEFT', 'ABSENT'] }, at: { gte: new Date(now.getTime() - RETRY_WINDOW_MS) } },
      orderBy: { at: 'asc' },
      take: RETRY_BATCH,
    });
    let delivered = 0;
    for (const row of rows) {
      try {
        const [guardian, record, name] = await Promise.all([
          this.prisma.schoolGuardian.findUnique({ where: { id: row.guardianId }, select: { userId: true } }),
          this.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId: row.studentId, date: row.date } } }),
          this.firstName(row.studentId),
        ]);
        if (!guardian?.userId || name === null) continue;
        // «Sababli» ariza yuborilgan — hali yetkazilmagan «kelmadi» endi ketmaydi (TZ U35).
        if (row.kind === 'ABSENT' && (await this.excusedOn(row.studentId, row.date))) continue;
        const key: AttendancePushKey = row.kind === 'LEFT' ? 'left' : row.kind === 'ABSENT' ? 'absent' : record?.status === 'LATE' ? 'late' : 'arrived';
        const time = (row.kind === 'LEFT' ? record?.outAt : record?.inAt) ?? tashkentHhmm(row.at);
        const data = { type: 'school_attendance', kind: row.kind, studentId: row.studentId, date: row.date };
        if (await this.push(guardian.userId, key, { name, time }, data)) {
          await this.markDelivered(row.id);
          delivered += 1;
        }
      } catch (err) {
        this.logger.warn(`davomat xabarini qayta yuborish: ${String(err)}`);
      }
    }
    return delivered;
  }

  /** Shu kunni qamragan faol «Sababli» ariza bormi. */
  private async excusedOn(studentId: string, date: string): Promise<boolean> {
    return (await this.prisma.schoolAbsenceNotice.count({ where: { studentId, ...coveringWhere(date) } })) > 0;
  }

  /** O'quvchining ilovaga ulangan ota-onalari (har biri — guardian yozuvi va foydalanuvchi). */
  async targets(studentId: string): Promise<ParentTarget[]> {
    const links = await this.prisma.schoolStudentGuardian.findMany({
      where: { studentId, guardian: { userId: { not: null }, linkStatus: 'LINKED' } },
      select: { guardian: { select: { id: true, userId: true } } },
      orderBy: { guardian: { createdAt: 'asc' } },
    });
    return links.flatMap(({ guardian }) => (guardian.userId ? [{ guardianId: guardian.id, userId: guardian.userId }] : []));
  }

  private async firstName(studentId: string): Promise<string | null> {
    const student = await this.prisma.schoolStudent.findUnique({ where: { id: studentId }, select: { firstName: true } });
    return student?.firstName ?? null;
  }

  /** Xabar yozuvini "egallash": allaqachon bor bo'lsa — null (push yuborilmaydi). */
  private async claim(
    notice: { schoolId: string; studentId: string; date: string },
    kind: ParentNoticeKind,
    guardianId: string,
  ): Promise<SchoolParentNotice | null> {
    try {
      return await this.prisma.schoolParentNotice.create({
        data: { schoolId: notice.schoolId, studentId: notice.studentId, date: notice.date, kind, guardianId },
      });
    } catch (err) {
      if (isUniqueViolation(err)) return null;
      throw err;
    }
  }

  private async markDelivered(id: string): Promise<void> {
    await this.prisma.schoolParentNotice.update({ where: { id }, data: { delivered: true } });
  }

  /** Ota-ona (vasiy) bo'yicha: to'xtatilmagan, sanasiga `PAYMENT_NOTICE_DAYS` yoki kam qolgan / o'tib ketgan to'lov. */
  private async paymentsDue(studentId: string, today: string): Promise<Map<string, PaymentDue>> {
    const rows = await this.prisma.schoolPaymentReminder.findMany({
      where: { studentIds: { has: studentId }, paused: false, nextDate: { lte: addDays(today, PAYMENT_NOTICE_DAYS) } },
      select: { id: true, guardianId: true, nextDate: true },
      orderBy: { nextDate: 'asc' },
    });
    const byGuardian = new Map<string, PaymentDue>();
    for (const r of rows) if (!byGuardian.has(r.guardianId)) byGuardian.set(r.guardianId, { id: r.id, nextDate: r.nextDate });
    return byGuardian;
  }

  private async push(
    userId: string,
    key: AttendancePushKey,
    params: { name: string; time: string },
    data: Record<string, string>,
    extraLine?: (lang: NotifLang) => string,
  ): Promise<boolean> {
    try {
      const lang = await this.fcm.getUserLang(userId);
      const text = attendancePushText(lang, key, params);
      const body = extraLine ? `${text.body}\n${extraLine(lang)}` : text.body;
      const result = await this.fcm.sendPushToUser(userId, { ...text, body, data });
      return result.sent > 0;
    } catch (err) {
      this.logger.warn(`davomat push xatosi: ${String(err)}`);
      return false;
    }
  }
}
