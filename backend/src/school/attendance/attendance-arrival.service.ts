// Kirish / chiqish yadrosi — xodim kioski (`KIOSK`), Parvoz Growth QR (`QR`)
// va NFC karta (`CARD`) uchun umumiy. Panel kiosk qoidasi: bugun kirgan bo'lsa — mavjud
// yozuv (`alreadyIn`); kirishsiz yozuv (masalan cron yoki xodim "kelmadi") bo'lsa — tuzatish bilan PRESENT/LATE
// ga o'tadi, faqat sababli (EXCUSED) holati saqlanadi; kechikish — smena boshi + lateAfterMinutes.

import { Injectable } from '@nestjs/common';
import { AttendanceSource, AttendanceStatus, Prisma, SchoolAttendanceConflict, SchoolAttendanceConflictKind } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { SchoolModeSyncService } from '../school-mode/school-mode-sync.service';
import { AttendanceConflictService } from './attendance-conflict.service';
import { isUniqueViolation } from './attendance-lookups';
import { AttendanceNotifyService } from './attendance-notify.service';
import { isLateAt, minutesToHhmm, tashkentMinute } from './attendance-time';
import { RecordWithCorrections, recordInclude } from './attendance-view';

export interface ArrivalContext {
  schoolId: string;
  studentId: string;
  classId: string | null;
  shiftStart: string;
  lateAfterMinutes: number;
  source: Extract<AttendanceSource, 'KIOSK' | 'QR' | 'CARD'>;
  /** Kiosk — navbatchi xodim; QR — `SYSTEM_STAFF_ID`. */
  byStaffId: string;
  now: Date;
}

export interface ArrivalResult {
  record: RecordWithCorrections;
  alreadyIn: boolean;
  /** Kirish xodim qaroriga zid (TZ U31) — sinf rahbari hal qiladi. */
  conflict?: SchoolAttendanceConflict | null;
}

type Tx = Prisma.TransactionClient;
type AfterWrite = (tx: Tx, record: RecordWithCorrections) => Promise<void>;

const ARRIVAL_REASON: Record<ArrivalContext['source'], string> = {
  KIOSK: 'Kirish nuqtasida qayd etildi',
  QR: 'Parvoz QR orqali qayd etildi',
  CARD: 'NFC karta bilan qayd etildi',
};

/** «Kelmadi»ni xodim qo'ygan (qo'lda belgilash yoki tuzatish) — tizim cron'i emas. */
function staffMarkedAbsent(record: RecordWithCorrections): boolean {
  if (record.status !== 'ABSENT') return false;
  return record.source === 'MANUAL' || record.corrections.at(-1)?.to === 'ABSENT';
}

/** Parallel so'rov bir xil (o'quvchi, kun) yozuvini yaratsa — bir marta qayta urinish. */
export async function retryOnConflict<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    return run();
  }
}

@Injectable()
export class AttendanceArrivalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: AttendanceNotifyService,
    private readonly schoolMode: SchoolModeSyncService,
    private readonly conflicts: AttendanceConflictService,
  ) {}

  /** Kirishni qayd etish (+ ota-onaga "keldi"/"kechikdi" — faqat yangi kirishda). */
  async arrive(ctx: ArrivalContext, afterWrite?: AfterWrite): Promise<ArrivalResult> {
    const result = await retryOnConflict(() => this.prisma.$transaction((tx) => this.arriveTx(tx, ctx, afterWrite)));
    if (result.conflict) await this.conflicts.notifyOpened(result.conflict);
    if (!result.alreadyIn) {
      await this.notify.notifyAttendance({
        schoolId: ctx.schoolId,
        studentId: ctx.studentId,
        date: result.record.date,
        kind: 'ARRIVED',
        push: result.record.status === 'LATE' ? 'late' : 'arrived',
        time: result.record.inAt ?? '',
      });
      // «Kirgandan boshlab bloklash» va hudud sharti kirishga bog'liq — telefon darhol yangilansin.
      await this.schoolMode.refreshStudent(ctx.studentId);
    }
    return result;
  }

  /**
   * Chiqish: kirgan va hali chiqmagan yozuvga `outAt` + OUT hodisasi, ota-onaga
   * "chiqdi" (bir marta). Parallel skanerlashda faqat bittasi yozadi.
   */
  async depart(ctx: Omit<ArrivalContext, 'shiftStart' | 'lateAfterMinutes' | 'byStaffId'>, recordId: string) {
    const time = minutesToHhmm(Math.floor(tashkentMinute(ctx.now)));
    const record = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.schoolAttendance.updateMany({
        where: { id: recordId, outAt: null, inAt: { not: null } },
        data: { outAt: time },
      });
      if (count === 0) return null;
      const updated = await tx.schoolAttendance.findUniqueOrThrow({ where: { id: recordId }, include: recordInclude });
      await tx.schoolAttendanceEvent.create({
        data: {
          schoolId: ctx.schoolId,
          at: ctx.now,
          date: updated.date,
          studentId: ctx.studentId,
          classId: ctx.classId,
          kind: 'OUT',
          source: ctx.source,
        },
      });
      return updated;
    });
    if (record) {
      await this.notify.notifyAttendance({
        schoolId: ctx.schoolId,
        studentId: ctx.studentId,
        date: record.date,
        kind: 'LEFT',
        push: 'left',
        time,
      });
      await this.schoolMode.refreshStudent(ctx.studentId);
    }
    return record;
  }

  private async arriveTx(tx: Tx, ctx: ArrivalContext, afterWrite?: AfterWrite): Promise<ArrivalResult> {
    const date = tashkentDay(ctx.now);
    const minute = tashkentMinute(ctx.now);
    const existing = await tx.schoolAttendance.findUnique({
      where: { studentId_date: { studentId: ctx.studentId, date } },
      include: recordInclude,
    });
    if (existing?.inAt) return { record: existing, alreadyIn: true };
    // Bola o'zi skanerlagan QR xodim qarorini (qo'lda / kiosk) bosib ketmaydi —
    // faqat tizim yozgan "kelmadi"ni tuzatadi (rasm orqali uzoqdan skanerlashga qarshi).
    if (existing && ctx.source === 'QR' && existing.source !== 'SYSTEM') return { record: existing, alreadyIn: true };

    const late = isLateAt(minute, ctx.shiftStart, ctx.lateAfterMinutes);
    // Sababli (EXCUSED) — xodim qarori (kasallik va h.k.): kelgani yoziladi, lekin holat va manba o'zgarmaydi
    // (TZ P04). «Sababli, lekin 08:20 da keldi» va xodim «Kelmadi» qo'ygan o'quvchi kelgani — sinf rahbari hal qiladigan
    // ziddiyat (TZ U31). Tizim (cron) «kelmadi»si — oddiy kechikish, ziddiyat emas.
    const keepExcused = existing?.status === 'EXCUSED';
    const conflictKind: SchoolAttendanceConflictKind | null = keepExcused
      ? 'EXCUSED_ARRIVAL'
      : existing && staffMarkedAbsent(existing)
        ? 'ABSENT_ARRIVAL'
        : null;
    const status: AttendanceStatus = keepExcused ? 'EXCUSED' : late ? 'LATE' : 'PRESENT';
    const source = keepExcused ? existing.source : ctx.source;
    const inAt = minutesToHhmm(Math.floor(minute));
    const hasParents = await this.notify.hasParentUsers(tx, ctx.studentId);
    if (existing && !keepExcused) {
      await tx.schoolAttendanceCorrection.create({
        data: {
          attendanceId: existing.id,
          at: ctx.now,
          byStaffId: ctx.byStaffId,
          from: existing.status,
          to: status,
          reason: ARRIVAL_REASON[ctx.source],
        },
      });
    }
    const data = { status, inAt, source, parentNotified: (existing?.parentNotified ?? false) || hasParents };
    const record = existing
      ? await tx.schoolAttendance.update({ where: { id: existing.id }, data, include: recordInclude })
      : await tx.schoolAttendance.create({
          data: { ...data, schoolId: ctx.schoolId, date, studentId: ctx.studentId, classId: ctx.classId },
          include: recordInclude,
        });
    await tx.schoolAttendanceEvent.create({
      data: {
        schoolId: ctx.schoolId,
        at: ctx.now,
        date,
        studentId: ctx.studentId,
        classId: ctx.classId,
        kind: 'IN',
        source: ctx.source,
        late,
      },
    });
    if (afterWrite) await afterWrite(tx, record);
    const conflict = conflictKind
      ? await this.conflicts.open(tx, { schoolId: ctx.schoolId, studentId: ctx.studentId, classId: ctx.classId, date, kind: conflictKind, at: ctx.now, time: inAt })
      : null;
    return { record, alreadyIn: false, conflict };
  }
}
