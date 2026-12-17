// Kiosk karta tegishi (`attendance.kiosk`): kartani aniqlash va tekshirish (NTAG 424 DNA
// kodi, hisoblagich — nusxa / qayta yuborishga qarshi), kirish yoki chiqishni qayd etish
// (QR bilan bir xil qoida), "bir o'qigichda 3 soniyada ikki karta" belgisi va jurnal.
// Natija har doim 200 + `result`: kiosk uni rang va ovoz bilan ko'rsatadi.

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SchoolAttendance, SchoolCardTapResult } from '@prisma/client';
import { EnvConfig } from '../../common/config/env.schema';
import { PrismaService } from '../../common/database/prisma.service';
import { buildSignedChildAvatarUrl } from '../../common/helpers/child-avatar-signature';
import { tashkentDay } from '../../common/time/tashkent';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { invalid } from '../common/school-errors';
import { msg, parseOrThrow } from '../common/school-zod';
import { AttendanceArrivalService } from './attendance-arrival.service';
import { AttendanceMovementService, MovementContext } from './attendance-movement.service';
import { QR_CLOSE_AFTER_MINUTES, QR_OPEN_BEFORE_MINUTES } from './attendance-child.service';
import { classNames } from './attendance-lookups';
import { studentName } from './attendance-view';
import { AttendanceClock, hhmmToMinutes, isSchoolDay, minutesToHhmm, tashkentMinute } from './attendance-time';
import { CardKeyService } from './card-keys.service';
import { uidVariants } from './card-sun';
import { cardTapSchema } from './cards.schemas';
import { StaffDaysService } from './staff-days.service';

/** Bir o'qigichda shu oraliqda ikki xil karta — "shubhali". */
export const SUSPICIOUS_WINDOW_MS = 3_000;
/** Kirish yoki chiqish qayd etilgach shu o'quvchining kartasi shuncha vaqt qayta hisoblanmaydi (NONE). */
export const TAP_COOLDOWN_MS = 60_000;
/** Navbatchi ekranidagi rasm havolasi shuncha vaqt amal qiladi. */
const PHOTO_URL_TTL_SEC = 10 * 60;
/** Oflayn navbatdagi tegish shundan eski bo'lsa — qabul qilinmaydi. */
export const MAX_QUEUED_TAP_AGE_MS = 12 * 3_600_000;
/** Kiosk soati server soatidan shuncha oldinda bo'lishi mumkin. */
const MAX_CLOCK_SKEW_MS = 2 * 60_000;

export interface CardTapView {
  result: SchoolCardTapResult;
  time: string;
  suspicious: boolean;
  cardNumber: string | null;
  /** Tanilmagan karta (UNKNOWN) seriya raqami — panelda xodim yoki o'quvchiga biriktirish uchun; boshqa holatlarda `null`. */
  uid: string | null;
  /** `photoUrl` — bola Parvoz ilovasida rasm qo'ygan bo'lsa (navbatchi ekranida, imzolangan qisqa muddatli havola). */
  student: { id: string; firstName: string; lastName: string; studentCode: string; photoUrl: string | null } | null;
  /** Xodim kartasi: ism, lavozim va rasm (navbatchi kartani boshqa odam tegizmaganini ko'radi). */
  staff: { id: string; fullName: string; position: string; photo: string | null; portrait: string | null } | null;
  className: string;
  status: string | null;
  /** Xodim kechikkan daqiqalar (kunning birinchi kirishida). */
  lateMinutes?: number;
}

/**
 * Tegish qayerdan keldi: maktab, yozuv kimning nomidan (`staffId` — navbatchi yoki Gate qurilmasining mas'ul xodimi)
 * va o'qigich belgisi (`kioskId` — "bir o'qigichda 3 soniyada 2 karta" qoidasi shu bo'yicha).
 */
export interface TapOrigin {
  schoolId: string;
  staffId: string;
  kioskId: string;
}

/** Tegish ma'lumoti: seriya raqami yoki kartadagi manzil, oflayn navbatdan bo'lsa — asl vaqti. */
export interface CardTapInput {
  uid?: string;
  url?: string;
  tappedAt?: string;
}

const staffTapSelect = {
  id: true,
  fullName: true,
  position: true,
  photo: true,
  portrait: true,
  active: true,
} as const;
const staffCardInclude = { staff: { select: staffTapSelect } } as const;
type StaffCardTap = Prisma.SchoolStaffCardGetPayload<{ include: typeof staffCardInclude }>;
const studentCardInclude = {
  student: { include: { class: { include: { shift: true } }, school: { select: { lateAfterMinutes: true } }, child: { select: { id: true, photoPath: true } } } },
} as const;

@Injectable()
export class CardTapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
    private readonly keys: CardKeyService,
    private readonly arrival: AttendanceArrivalService,
    private readonly movement: AttendanceMovementService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly staffDays: StaffDaysService,
  ) {}

  /** Navbatchi kioski (brauzer): `attendance.kiosk` ruxsati; kiosk belgisi so'rovdan, yo'q bo'lsa — xodimning o'zi. */
  async tap(actor: SchoolActor, input: unknown): Promise<CardTapView> {
    assertCan(actor, 'attendance.kiosk');
    const data = parseOrThrow(cardTapSchema, input);
    return this.record({ schoolId: actor.schoolId, staffId: actor.staffId, kioskId: data.kioskId || actor.staffId }, data);
  }

  /**
   * «Parvoz Gate» qurilmasi: kalit guard'da tekshirilgan. Yozuv qurilmaning mas'ul xodimi nomidan; kiosk belgisi —
   * qurilma + o'qigich, shuning uchun ikki o'qigichdagi bir vaqtli tegishlar «3 soniyada 2 karta» bo'lib qolmaydi.
   */
  tapFromGate(origin: TapOrigin, data: CardTapInput): Promise<CardTapView> {
    return this.record(origin, data);
  }

  private async record(origin: TapOrigin, data: CardTapInput): Promise<CardTapView> {
    const now = this.clock.now();
    const tappedAt = this.tapTime(data.tappedAt, now);
    const { kioskId } = origin;
    const base = { time: minutesToHhmm(Math.floor(tashkentMinute(tappedAt))), suspicious: false, cardNumber: null, uid: null, student: null, staff: null, className: '', status: null };

    const identity = await this.keys.identify(origin.schoolId, data);
    if (!identity) return this.log(origin, { ...base, result: 'INVALID' }, { tappedAt, kioskId });

    const card = await this.findStudentCard(origin.schoolId, identity.uid);
    const meta = { tappedAt, kioskId, uid: identity.uid };
    if (!card) {
      const staffCard = await this.findStaffCard(origin.schoolId, identity.uid);
      if (!staffCard) return this.log(origin, { ...base, uid: identity.uid, result: 'UNKNOWN' }, meta);
      return this.staffTap(origin, staffCard, identity, base, meta);
    }

    const student = card.student;
    const cls = student.class;
    const classes = await classNames(this.prisma, origin.schoolId, [student.classId]);
    const known = {
      ...base,
      cardNumber: card.number,
      student: {
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        studentCode: student.studentCode,
        photoUrl: student.child?.photoPath ? this.photoUrl(student.child.id) : null,
      },
      className: (student.classId && classes.get(student.classId)) || '',
    };
    const cardMeta = { ...meta, cardId: card.id, studentId: student.id };

    // NTAG 424 DNA kartasi imzosiz o'qilsa — nusxa (faqat UID ko'chirilgan); hisoblagich faqat oshishi kerak.
    if (card.kind === 'SUN' && identity.kind !== 'SUN') return this.log(origin, { ...known, result: 'INVALID' }, cardMeta);
    if (identity.counter !== null && !(await this.acceptCounter(card.id, identity.counter))) {
      return this.log(origin, { ...known, result: 'INVALID' }, cardMeta);
    }
    if (card.status !== 'ACTIVE' || student.archived) return this.log(origin, { ...known, result: 'BLOCKED' }, cardMeta);
    const suspicious = await this.isSuspicious(origin.schoolId, kioskId, card.id, tappedAt);
    if (!cls || !(await this.withinSchoolHours(origin.schoolId, cls.shift, tappedAt))) {
      return this.log(origin, { ...known, suspicious, result: 'OUTSIDE' }, cardMeta);
    }

    const ctx = { schoolId: origin.schoolId, studentId: student.id, classId: cls.id, source: 'CARD' as const, now: tappedAt };
    const existing = await this.prisma.schoolAttendance.findUnique({
      where: { studentId_date: { studentId: student.id, date: tashkentDay(tappedAt) } },
    });
    let result: SchoolCardTapResult = 'NONE';
    let status = existing?.status ?? null;
    // Kirish/chiqishdan keyin 1 daqiqa: qayta tegish hech narsa o'zgartirmaydi (ikki marta o'qish, adashib tegish).
    if (await this.inCooldown(student.id, tappedAt)) return this.log(origin, { ...known, suspicious, result, status }, cardMeta);
    if (!existing?.inAt) {
      const arrived = await this.arrival.arrive({
        ...ctx,
        shiftStart: cls.shift.start,
        lateAfterMinutes: student.school.lateAfterMinutes,
        byStaffId: origin.staffId,
      });
      result = arrived.alreadyIn ? 'NONE' : 'IN';
      status = arrived.record.status;
    } else {
      const duringShift = tashkentMinute(tappedAt) < hhmmToMinutes(cls.shift.end);
      result = await this.moveInOrOut(existing, { ...ctx, duringShift, studentName: studentName(student), className: known.className });
    }
    await this.prisma.schoolCard.update({ where: { id: card.id }, data: { lastTapAt: tappedAt } });
    return this.log(origin, { ...known, suspicious, result, status }, cardMeta);
  }

  /**
   * Xodim kartasi: imzo va hisoblagich o'quvchi kartasi kabi tekshiriladi; keyin ish kuni (keldi / ketdi /
   * qaytdi). Dars vaqtidan tashqari ham qayd etiladi (xodim erta keladi, kech qoladi); ota-onaga xabar yo'q.
   */
  private async staffTap(
    origin: TapOrigin,
    card: StaffCardTap,
    identity: { kind: string; counter: number | null },
    base: Omit<CardTapView, 'result'>,
    meta: { tappedAt: Date; kioskId: string; uid: string },
  ): Promise<CardTapView> {
    const { staff } = card;
    const known: Omit<CardTapView, 'result'> = {
      ...base,
      cardNumber: card.number,
      staff: { id: staff.id, fullName: staff.fullName, position: staff.position, photo: staff.photo, portrait: staff.portrait },
    };
    const cardMeta = { ...meta, cardId: card.id, holderStaffId: staff.id };
    if (card.kind === 'SUN' && identity.kind !== 'SUN') return this.log(origin, { ...known, result: 'INVALID' }, cardMeta);
    if (identity.counter !== null) {
      const { count } = await this.prisma.schoolStaffCard.updateMany({
        where: { id: card.id, OR: [{ lastCounter: null }, { lastCounter: { lt: identity.counter } }] },
        data: { lastCounter: identity.counter },
      });
      if (count === 0) return this.log(origin, { ...known, result: 'INVALID' }, cardMeta);
    }
    if (card.status !== 'ACTIVE' || !staff.active) return this.log(origin, { ...known, result: 'BLOCKED' }, cardMeta);
    const suspicious = await this.isSuspicious(origin.schoolId, meta.kioskId, card.id, meta.tappedAt);
    // Jurnal yozuvi `staffDays.tap` tranzaksiyasi ichida (1 daqiqalik qayta tegish qoidasi poygasiz).
    const { result, day } = await this.staffDays.tap(origin.schoolId, staff, meta.tappedAt, {
      cardId: card.id,
      uid: meta.uid,
      kioskId: meta.kioskId,
      actorStaffId: origin.staffId,
      suspicious,
    });
    await this.prisma.schoolStaffCard.update({ where: { id: card.id }, data: { lastTapAt: meta.tappedAt } });
    return { ...known, suspicious, result, status: day?.status ?? null, lateMinutes: day?.lateMinutes ?? 0 };
  }

  /** O'quvchi kartasi: avval aynan shu UID, topilmasa — teskari tartibdagisi (karta boshqa o'qigichda biriktirilgan). */
  private async findStudentCard(schoolId: string, uid: string) {
    for (const variant of uidVariants(uid)) {
      const card = await this.prisma.schoolCard.findUnique({ where: { schoolId_uid: { schoolId, uid: variant } }, include: studentCardInclude });
      if (card) return card;
    }
    return null;
  }

  /** Xodim kartasi — o'quvchi kartasi kabi ikkala tartibda. */
  private async findStaffCard(schoolId: string, uid: string): Promise<StaffCardTap | null> {
    for (const variant of uidVariants(uid)) {
      const card = await this.prisma.schoolStaffCard.findUnique({ where: { schoolId_uid: { schoolId, uid: variant } }, include: staffCardInclude });
      if (card) return card;
    }
    return null;
  }

  /** Oflayn navbat vaqti: 12 soatdan eski — rad; kelajakdagi (soat farqi) — hozir. */
  private tapTime(raw: string | undefined, now: Date): Date {
    if (!raw) return now;
    const at = new Date(raw);
    if (now.getTime() - at.getTime() > MAX_QUEUED_TAP_AGE_MS) throw invalid(`tappedAt: ${msg.date}`);
    return at.getTime() > now.getTime() + MAX_CLOCK_SKEW_MS ? now : at;
  }

  /** Hisoblagich oxirgisidan katta bo'lsagina qabul (parallel tegishda ham bittasi o'tadi). */
  private async acceptCounter(cardId: string, counter: number): Promise<boolean> {
    const { count } = await this.prisma.schoolCard.updateMany({
      where: { id: cardId, OR: [{ lastCounter: null }, { lastCounter: { lt: counter } }] },
      data: { lastCounter: counter },
    });
    return count > 0;
  }

  /**
   * Kelgan o'quvchining navbatdagi tegishi: ichkarida bo'lsa — chiqish, tashqarida bo'lsa — qaytish (kunda necha marta
   * bo'lsa ham). Kunning birinchi chiqishi smenadan keyin bo'lsa — odatdagi «ketdi» (`depart`, LEFT xabari bir marta).
   * Faqat kelgan (PRESENT / LATE) o'quvchi uchun; sababli / erta ketgan holatlarga tegilmaydi.
   */
  private async moveInOrOut(record: SchoolAttendance, ctx: MovementContext): Promise<SchoolCardTapResult> {
    if (record.status !== 'PRESENT' && record.status !== 'LATE') return 'NONE';
    if (record.outAt) return (await this.movement.move(ctx, record.id, 'IN')) ? 'IN' : 'NONE';
    const firstExit = (await this.prisma.schoolAttendanceEvent.count({ where: { studentId: ctx.studentId, date: record.date, kind: 'OUT' } })) === 0;
    if (!ctx.duringShift && firstExit) return (await this.arrival.depart(ctx, record.id)) ? 'OUT' : 'NONE';
    return (await this.movement.move(ctx, record.id, 'OUT')) ? 'OUT' : 'NONE';
  }

  private photoUrl(childId: string): string {
    return buildSignedChildAvatarUrl(
      this.config.get('PUBLIC_BASE_URL', { infer: true }),
      childId,
      this.config.get('JWT_ACCESS_SECRET', { infer: true }),
      PHOTO_URL_TTL_SEC,
    );
  }

  /** Shu o'quvchining kartasi bilan oxirgi `TAP_COOLDOWN_MS` ichida kirish yoki chiqish qayd etilganmi. */
  private async inCooldown(studentId: string, tappedAt: Date): Promise<boolean> {
    const recent = await this.prisma.schoolCardTap.findFirst({
      where: { studentId, result: { in: ['IN', 'OUT'] }, tappedAt: { gt: new Date(tappedAt.getTime() - TAP_COOLDOWN_MS), lte: tappedAt } },
      select: { id: true },
    });
    return recent !== null;
  }

  /** Shu o'qigichda 3 soniya ichida boshqa karta tegizilganmi. */
  private async isSuspicious(schoolId: string, kioskId: string, cardId: string, tappedAt: Date): Promise<boolean> {
    const previous = await this.prisma.schoolCardTap.findFirst({
      where: {
        schoolId,
        kioskId,
        cardId: { not: null },
        tappedAt: { gte: new Date(tappedAt.getTime() - SUSPICIOUS_WINDOW_MS), lte: tappedAt },
      },
      orderBy: { tappedAt: 'desc' },
      select: { cardId: true },
    });
    return Boolean(previous && previous.cardId !== cardId);
  }

  /** QR bilan bir xil oyna: dars kuni, smena boshidan 2 soat oldin — tugaganidan 3 soat keyin. */
  private async withinSchoolHours(schoolId: string, shift: { start: string; end: string; weekdays: number[] }, at: Date): Promise<boolean> {
    const date = tashkentDay(at);
    const holiday = await this.prisma.schoolHoliday.findUnique({ where: { schoolId_date: { schoolId, date } } });
    const minute = tashkentMinute(at);
    return (
      isSchoolDay(date, shift, new Set(holiday ? [date] : [])) &&
      minute >= hhmmToMinutes(shift.start) - QR_OPEN_BEFORE_MINUTES &&
      minute <= hhmmToMinutes(shift.end) + QR_CLOSE_AFTER_MINUTES
    );
  }

  private async log(
    origin: TapOrigin,
    view: CardTapView,
    meta: { tappedAt: Date; kioskId: string; uid?: string; cardId?: string; studentId?: string; holderStaffId?: string },
  ): Promise<CardTapView> {
    await this.prisma.schoolCardTap.create({
      data: {
        schoolId: origin.schoolId,
        tappedAt: meta.tappedAt,
        cardId: meta.cardId ?? null,
        studentId: meta.studentId ?? null,
        holderStaffId: meta.holderStaffId ?? null,
        uid: meta.uid ?? null,
        result: view.result,
        suspicious: view.suspicious,
        kioskId: meta.kioskId,
        staffId: origin.staffId,
      },
    });
    return view;
  }
}
