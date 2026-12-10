// «Rahbar» telefonidagi «Maktab» bosh sahifasi (TZ U53): hozirgi davomat yig'masi va «Diqqat» — eng muhim 3 ta ish
// (favqulodda rejim, javobsiz erta ketish, ochiq davomat ziddiyati, kechikkan yo'qlama). Matn yo'q — `kind`, `count` va
// ochiladigan joy uchun id'lar; ilova tarjima qiladi, bo'sh ro'yxatda «Hammasi joyida» deydi. `generatedAt` — internet
// bo'lmaganda ilova oxirgi ma'lumot vaqtini ko'rsatadi. Tez amallarni ilova `me.permissions` dan chiqaradi.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { attendedRate, DayCounts } from '../attendance/attendance-view';
import { actorCan, allowedClassIds, assertCan, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { emergencyLive } from '../school-mode/school-mode-store';
import { AttentionItem, toAttention, topAttention } from './leader-rules';
import { LeaderAttendanceService } from './leader-attendance.service';
import { rateDelta } from './leader-trend';

/** `delta` — foiz punkti, bir xona aniqlikda (ilovada «+1,2%»); `previousDate` — solishtirilgan o'quv kuni. */
export interface AttendanceTrend {
  previousDate: string;
  delta: number;
}

@Injectable()
export class LeaderHomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
    private readonly attendance: LeaderAttendanceService,
  ) {}

  async home(actor: SchoolActor) {
    assertCan(actor, 'dashboard.view');
    const now = this.clock.now();
    const date = tashkentDay(now);
    const seesAttendance = actorCan(actor, 'attendance.view');
    const [day, emergency, exits, conflicts] = await Promise.all([
      seesAttendance ? this.attendance.today(actor) : null,
      actorCan(actor, 'schoolMode.view') ? this.emergency(actor, now) : null,
      seesAttendance
        ? this.prisma.schoolEarlyExit.findMany({
            where: { schoolId: actor.schoolId, date, status: 'PENDING', ...classScopeWhere(actor, 'attendance.view') },
            orderBy: { requestedAt: 'asc' },
            select: { id: true, classId: true },
          })
        : [],
      seesAttendance
        ? this.prisma.schoolAttendanceConflict.findMany({
            where: { schoolId: actor.schoolId, date, status: 'OPEN', ...classScopeWhere(actor, 'attendance.view') },
            orderBy: { at: 'asc' },
            select: { id: true, classId: true },
          })
        : [],
    ]);
    const late = (day?.rows ?? []).filter((r) => r.rollcallLate).map((r) => ({ id: r.classId, classId: r.classId }));
    const counts = day?.totals ?? null;
    const decided = counts ? counts.total - counts.pending : 0;
    const trend = counts && decided > 0 ? await this.trend(actor, now, counts, day?.rows.map((r) => r.classId) ?? []) : null;
    return {
      generatedAt: now.toISOString(),
      date,
      schoolDay: (day?.rows.length ?? 0) > 0,
      attendance: counts
        ? { counts, rate: decided > 0 ? attendedRate(counts) : null, arrived: counts.present + counts.late + counts.leftEarly, decided, trend }
        : null,
      attention: topAttention([
        emergency,
        toAttention('EARLY_EXIT_PENDING', exits),
        toAttention('ATTENDANCE_CONFLICT', conflicts),
        toAttention('ROLLCALL_LATE', late),
      ]),
    };
  }

  /**
   * «Maktabda hozir» trendi (D03 «+1,2%», «kechaga nisbatan»): bugungi «keldi» ulushi oldingi o'quv kunining xuddi shu
   * soatidagi ulushidan necha foiz punkt farq qiladi. Oldingi kun topilmasa yoki o'sha paytgacha hech kim belgilanmagan
   * bo'lsa — `null` (ilova belgini ko'rsatmaydi).
   */
  private async trend(actor: SchoolActor, now: Date, today: DayCounts, classIds: readonly string[]): Promise<AttendanceTrend | null> {
    const previous = await this.attendance.previousDayCounts(actor, now, classIds);
    const delta = previous ? rateDelta(today, previous.counts) : null;
    return previous && delta !== null ? { previousDate: previous.date, delta } : null;
  }

  /** Faol favqulodda rejim (doiradagi sinflarga tegsa) — bitta band; sinf rejimida — o'sha sinflar. */
  private async emergency(actor: SchoolActor, now: Date): Promise<AttentionItem | null> {
    const e = await this.prisma.schoolEmergency.findUnique({ where: { schoolId: actor.schoolId } });
    if (!e || !emergencyLive(e, now)) return null;
    const classIds = e.scope === 'CLASS' ? e.classIds : [];
    const allowed = allowedClassIds(actor, 'schoolMode.view');
    if (allowed && e.scope === 'CLASS' && !classIds.some((id) => allowed.includes(id))) return null;
    return { kind: 'EMERGENCY', count: 1, ids: [], classIds: classIds.slice(0, 20) };
  }
}
