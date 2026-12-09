// «Darsda yo'q» — ota-onaga (TZ U39, Q03, P29c) — har daqiqada (Toshkent). 1-dars yo'qlamasida eshikdan kirgan, lekin darsda
// yo'q o'quvchi ziddiyatini avval sinf rahbari (NOW push) va navbatchi (lenta) aniqlaydi; 15 daqiqada hal bo'lmasa —
// ota-onaga bir marta: «07:52 da maktabga kirgan, 1-darsda yo'q. Sinf rahbari aniqlamoqda» (vaqt — maktabga kirgan payti).
// Hal bo'lgan ziddiyat bo'yicha xabar yo'q. Bir marta: `parentNotifiedAt` shartli yoziladi (ikki server nusxasi yoki takror
// tick ikkinchi push bermaydi); yuborib bo'lmasa (FCM xatosi) — belgi qaytariladi, keyingi daqiqada qayta urinadi (ziddiyat
// ochiq ekan). Faqat bugungi ziddiyatlar.

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SchoolAttendanceConflict } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ, tashkentDay } from '../../common/time/tashkent';
import { AttendanceNotifyService } from './attendance-notify.service';
import { tashkentHhmm } from './attendance-time';

/** Ziddiyat ochilgandan keyin ota-onaga xabargacha (Q03). */
export const NOT_IN_CLASS_PARENT_DELAY_MINUTES = 15;
const MINUTE_MS = 60_000;
const BATCH = 200;
/** Maktabga kirish — karta, kiosk yoki QR (`roll-call.service.ts` bilan bir xil). */
const DOOR_SOURCES = ['CARD', 'KIOSK', 'QR'] as const;

@Injectable()
export class NotInClassParentCron {
  private readonly logger = new Logger(NotInClassParentCron.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: AttendanceNotifyService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'school-not-in-class-parent', timeZone: TASHKENT_TZ })
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const notified = await this.sweep(new Date());
      if (notified > 0) this.logger.log(`«darsda yo'q» — ota-onaga: ${notified} ta`);
    } catch (err) {
      this.logger.error(`«darsda yo'q» cron xatosi: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Xabar berilgan (yoki oluvchisi yo'q deb yopilgan) ziddiyatlar soni; yuborib bo'lmaganlari — keyingi daqiqada. */
  async sweep(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.schoolAttendanceConflict.findMany({
      where: {
        date: tashkentDay(now),
        status: 'OPEN',
        kind: 'NOT_IN_CLASS',
        parentNotifiedAt: null,
        at: { lte: new Date(now.getTime() - NOT_IN_CLASS_PARENT_DELAY_MINUTES * MINUTE_MS) },
        school: { status: 'ACTIVE' },
      },
      orderBy: { at: 'asc' },
      take: BATCH,
    });
    let notified = 0;
    for (const conflict of due) {
      try {
        const time = await this.entryTime(conflict);
        const { count } = await this.prisma.schoolAttendanceConflict.updateMany({
          where: { id: conflict.id, status: 'OPEN', parentNotifiedAt: null },
          data: { parentNotifiedAt: now },
        });
        if (count === 0) continue;
        const outcome = await this.notify.notifyNotInClass({ studentId: conflict.studentId, date: conflict.date, time });
        if (outcome === 'FAILED') {
          await this.prisma.schoolAttendanceConflict.updateMany({ where: { id: conflict.id, parentNotifiedAt: now }, data: { parentNotifiedAt: null } });
          continue;
        }
        notified += 1;
      } catch (err) {
        this.logger.warn(`«darsda yo'q» xabari (${conflict.id}): ${String(err)}`);
      }
    }
    return notified;
  }

  /** Maktabga kirgan payti: kunlik yozuvdagi kirish, bo'lmasa — bugungi birinchi eshik hodisasi. */
  private async entryTime(conflict: SchoolAttendanceConflict): Promise<string> {
    const record = await this.prisma.schoolAttendance.findUnique({
      where: { studentId_date: { studentId: conflict.studentId, date: conflict.date } },
      select: { inAt: true },
    });
    if (record?.inAt) return record.inAt;
    const entry = await this.prisma.schoolAttendanceEvent.findFirst({
      where: { studentId: conflict.studentId, date: conflict.date, kind: 'IN', source: { in: [...DOOR_SOURCES] } },
      orderBy: { at: 'asc' },
      select: { at: true },
    });
    return entry ? tashkentHhmm(entry.at) : conflict.time;
  }
}
