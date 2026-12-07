// Erta ketish so'rovi → sinf rahbari telefoniga push (TZ U32, U42). Olib ketishgacha ≤ 45 daqiqa — `NOW`, aks holda
// keyingi tanaffusda (`NEXT_BREAK`). Kutilayotgan so'rov chegaraga yetganda bir marta `NOW` ga ko'tariladi (eskalatsiya:
// yaratilganda ham, har daqiqalik cron'da ham; `escalatedAt` — ikkinchi marta ko'tarilmasin). Qaror qilinsa — hali
// yuborilmagan push navbatdan olib tashlanadi. Push xatosi so'rovni / qarorni buzmaydi (faqat jurnalga).

import { Injectable, Logger } from '@nestjs/common';
import { SchoolEarlyExit } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { earlyExitUrgency } from './attendance-escalation';
import { homeroomStaffOf } from './attendance-lookups';
import { AttendanceClock, tashkentMinute } from './attendance-time';

type ExitRef = Pick<SchoolEarlyExit, 'id' | 'schoolId' | 'classId' | 'date' | 'time'>;

const dedupeKey = (id: string) => `EARLY_EXIT:${id}`;

@Injectable()
export class AttendanceEarlyExitPushService {
  private readonly logger = new Logger(AttendanceEarlyExitPushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: StaffPushQueueService,
    private readonly clock: AttendanceClock,
  ) {}

  /** Yangi so'rov: sinf rahbariga push (u o'zi yaratgan bo'lsa — yo'q). ≤ 45 daqiqa — darhol NOW va eskalatsiya qilingan. */
  async requested(exit: ExitRef, creatorStaffId: string | null): Promise<void> {
    try {
      const homeroom = await homeroomStaffOf(this.prisma, exit.classId);
      if (!homeroom) return;
      const now = this.clock.now();
      if (homeroom === creatorStaffId) {
        // Sinf rahbari o'zi yaratdi — unga na hozir, na eskalatsiyada push kerak emas.
        await this.prisma.schoolEarlyExit.updateMany({ where: { id: exit.id, escalatedAt: null }, data: { escalatedAt: now } });
        return;
      }
      const urgency = exit.date === tashkentDay(now) ? earlyExitUrgency(exit.time, tashkentMinute(now)) : 'NEXT_BREAK';
      if (urgency === 'NOW') {
        await this.prisma.schoolEarlyExit.updateMany({ where: { id: exit.id, escalatedAt: null }, data: { escalatedAt: now } });
      }
      await this.enqueue(exit, homeroom, urgency);
    } catch (err) {
      this.logger.warn(`erta ketish pushi navbatga qo'yilmadi (${exit.id}): ${String(err)}`);
    }
  }

  /** Eskalatsiya: bugungi kutilayotgan, hali ko'tarilmagan va chegaraga yetgan so'rovlar → NOW. Ko'tarilganlar soni. */
  async escalate(now: Date): Promise<number> {
    const today = tashkentDay(now);
    const minute = tashkentMinute(now);
    const due = (
      await this.prisma.schoolEarlyExit.findMany({
        where: { date: today, status: 'PENDING', escalatedAt: null },
        select: { id: true, schoolId: true, classId: true, date: true, time: true },
      })
    ).filter((e) => earlyExitUrgency(e.time, minute) === 'NOW');
    let escalated = 0;
    for (const exit of due) {
      // Parallel nusxa (yoki qaror) bilan poyga: faqat hali PENDING va ko'tarilmaganini bir marta.
      const { count } = await this.prisma.schoolEarlyExit.updateMany({
        where: { id: exit.id, status: 'PENDING', escalatedAt: null },
        data: { escalatedAt: now },
      });
      if (count === 0) continue;
      escalated += 1;
      try {
        const homeroom = await homeroomStaffOf(this.prisma, exit.classId);
        if (!homeroom) continue;
        await this.enqueue(exit, homeroom, 'NOW');
        // Ko'tarish va navbatga qo'yish orasida qaror qilingan bo'lsa — eskirgan push qolmasin.
        const still = await this.prisma.schoolEarlyExit.findUnique({ where: { id: exit.id }, select: { status: true } });
        if (still?.status !== 'PENDING') await this.queue.cancel({ staffId: homeroom, dedupeKey: dedupeKey(exit.id) });
      } catch (err) {
        this.logger.warn(`erta ketish eskalatsiyasi pushi (${exit.id}): ${String(err)}`);
      }
    }
    return escalated;
  }

  /** Qaror qilindi — hali yuborilmagan push kerak emas. */
  async decided(exit: ExitRef): Promise<void> {
    try {
      const homeroom = await homeroomStaffOf(this.prisma, exit.classId);
      if (homeroom) await this.queue.cancel({ staffId: homeroom, dedupeKey: dedupeKey(exit.id) });
    } catch (err) {
      this.logger.warn(`erta ketish pushini bekor qilish (${exit.id}): ${String(err)}`);
    }
  }

  private enqueue(exit: ExitRef, staffId: string, urgency: 'NOW' | 'NEXT_BREAK') {
    return this.queue.enqueue({
      schoolId: exit.schoolId,
      staffId,
      kind: 'EARLY_EXIT',
      urgency,
      classId: exit.classId,
      dedupeKey: dedupeKey(exit.id),
      data: { earlyExitId: exit.id },
    });
  }
}
