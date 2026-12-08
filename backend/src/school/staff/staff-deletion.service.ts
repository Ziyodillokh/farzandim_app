// Xodim hisobini o'chirish so'rovi (TZ U08, P22b). Xodim o'zi so'raydi («Parvoz Ustoz» ilovasi yoki panel profili):
// hisob darhol faolsiz, barcha sessiyalar yopiladi, telefonlarga bir martalik tozalash xabari ketadi, xodimlarni
// boshqaruvchiga (direktor) bildirishnoma. 30 kun ichida direktor xodimni qayta faollashtirsa — so'rov bekor
// (`StaffService.setActive`). Muddat o'tgach har kecha anonimlashtiriladi: shaxsiy ma'lumot o'chadi, ism «Sobiq xodim»;
// maktab yozuvlari (davomat, tabel, yozishmalar, jurnal) joyida qoladi — faqat ulardagi ism / IP / tafsilot tozalanadi.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, SchoolStaff, SchoolStaffRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../common/time/tashkent';
import { isProtectedRole, roleHas, SCHOOL_ROLES } from '../auth/permissions';
import { SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { StaffPushService } from '../mobile/staff-push.service';

export const STAFF_DELETION_KIND = 'STAFF_DELETION_REQUEST';
export const FORMER_STAFF_NAME = 'Sobiq xodim';
export const STAFF_DELETION_GRACE_MS = 30 * 24 * 3_600_000;
/** Bir kechada ko'pi bilan shuncha xodim — qolgani keyingi kechaga. */
const ANONYMIZE_BATCH = 100;
const STAFF_HREF = '/staff';
const SYSTEM_ACTOR = 'Tizim';
/** Bitta xodimni anonimlashtirish — katta jurnalli maktabda ham shu vaqtga sig'adi. */
const ANONYMIZE_TX_TIMEOUT_MS = 30_000;

/** So'rov kimga ko'rinadi: xodimlarni boshqaradigan rollar (hozir — direktor). */
export const STAFF_DELETION_NOTIFY_ROLES: readonly SchoolStaffRole[] = (Object.keys(SCHOOL_ROLES) as SchoolStaffRole[]).filter(
  (role) => roleHas(role, 'staff.manage'),
);

/**
 * Panel (WEB) — joriy parol bilan: ochiq qolgan tab orqali boshqa odam hisobni yopa olmasin. Ilova (MOBILE) — parolsiz
 * (QR bilan ulangan o'qituvchida parol bo'lmasligi mumkin): ilova PIN / biometriyadan keyin so'rovni qurilma kaliti bilan
 * imzolaydi — kontrollerdagi `@StepUp()` (TZ U62) imzosiz so'rovni o'tkazmaydi.
 */
const requestSchema = z.object({ confirm: z.literal(true), password: z.string().max(200).optional() });

export interface StaffDeletionView {
  requestedAt: string;
  /** Shu vaqtdan keyingi tungi ishda anonimlashtiriladi. */
  anonymizeAfter: string;
}

const viewOf = (requestedAt: Date): StaffDeletionView => ({
  requestedAt: requestedAt.toISOString(),
  anonymizeAfter: new Date(requestedAt.getTime() + STAFF_DELETION_GRACE_MS).toISOString(),
});

/**
 * Maktab boshqaruvi va bolaning maxfiy ishi bilan bog'liq hisoblar — faqat Parvoz operatori orqali: direktor o'zini
 * o'chirsa maktab boshqaruvsiz qoladi, psixolog hisobi himoyalangan (TZ P14).
 */
const isOperatorManaged = (role: SchoolStaffRole) => STAFF_DELETION_NOTIFY_ROLES.includes(role) || isProtectedRole(role);

@Injectable()
export class StaffDeletionService {
  private readonly logger = new Logger(StaffDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly push: StaffPushService,
  ) {}

  /** Xodimning o'z so'rovi. Takroriy so'rov — o'sha sana bilan (idempotent). */
  async request(actor: SchoolActor, input: unknown): Promise<StaffDeletionView> {
    const data = parseOrThrow(requestSchema, input);
    if (actor.channel !== 'MOBILE') await this.assertPassword(actor, data.password);
    const view = await this.prisma.$transaction(async (tx) => {
      const staff = await lockStaff(tx, actor.schoolId, actor.staffId);
      if (!staff) throw notFound(actor.staffId);
      if (staff.deletionRequestedAt) return viewOf(staff.deletionRequestedAt);
      if (isOperatorManaged(staff.role)) throw conflict('deletion: operator');
      const now = new Date();
      await tx.schoolStaff.update({
        where: { id: staff.id },
        data: { deletionRequestedAt: now, active: false, tokenVersion: { increment: 1 } },
      });
      await tx.schoolStaffSession.updateMany({ where: { staffId: staff.id, revokedAt: null }, data: { revokedAt: now } });
      // Bosmaxona navbatidan chiqadi — faolsiz xodimga karta chop etilmaydi (`setActive(false)` bilan bir xil).
      await tx.schoolStaffCardReservation.deleteMany({ where: { staffId: staff.id, schoolId: actor.schoolId } });
      await tx.schoolStaffNotification.create({
        data: {
          schoolId: actor.schoolId,
          kind: STAFF_DELETION_KIND,
          at: now,
          roles: [...STAFF_DELETION_NOTIFY_ROLES],
          classIds: [],
          // `staffId` — anonimlashtirishda shu yozuvni topish uchun; lentaga faqat ism chiqadi.
          params: { name: staff.fullName, staffId: staff.id },
          href: STAFF_HREF,
        },
      });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staff.deletionRequest',
          summary: `Hisobni o'chirishni so'radi: ${staff.fullName}`,
          entityId: staff.id,
          params: { name: staff.fullName },
        },
        tx,
      );
      return viewOf(now);
    });
    await this.push.wipeRevoked(actor.staffId);
    return view;
  }

  private async assertPassword(actor: SchoolActor, password: string | undefined): Promise<void> {
    const staff = await this.prisma.schoolStaff.findFirst({ where: { id: actor.staffId, schoolId: actor.schoolId }, select: { passwordHash: true } });
    if (!password || !staff?.passwordHash || !(await bcrypt.compare(password, staff.passwordHash))) {
      throw invalid('password: errors.auth.wrongPassword');
    }
  }

  /** Muddati o'tgan so'rovlar — har kecha. Natija — anonimlashtirilganlar soni. Xato bitta xodimda — qolganlari davom etadi. */
  @Cron('0 55 3 * * *', { name: 'school-staff-anonymize', timeZone: TASHKENT_TZ })
  async anonymizeDue(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - STAFF_DELETION_GRACE_MS);
    let due: { id: string; schoolId: string }[];
    try {
      due = await this.prisma.schoolStaff.findMany({
        where: { deletionRequestedAt: { lte: cutoff }, anonymizedAt: null, active: false },
        select: { id: true, schoolId: true },
        orderBy: { deletionRequestedAt: 'asc' },
        take: ANONYMIZE_BATCH,
      });
    } catch (error) {
      this.logger.error('staff anonymize lookup failed', error instanceof Error ? error.stack : String(error));
      return 0;
    }
    let done = 0;
    for (const staff of due) {
      try {
        if (await this.anonymize(staff.schoolId, staff.id, cutoff, now)) done += 1;
      } catch (error) {
        this.logger.error(`staff anonymize failed: ${staff.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
    return done;
  }

  /** Qator qulf ostida qayta tekshiriladi: shu orada direktor qayta faollashtirgan bo'lsa — tegilmaydi. */
  private anonymize(schoolId: string, staffId: string, cutoff: Date, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const staff = await lockStaff(tx, schoolId, staffId);
      const due = staff && !staff.active && !staff.anonymizedAt && staff.deletionRequestedAt && staff.deletionRequestedAt <= cutoff;
      if (!due) return false;
      await scrubNameSnapshots(tx, schoolId, staffId, staff.fullName);
      await tx.schoolStaff.update({ where: { id: staffId }, data: { ...ANONYMIZED_FIELDS, anonymizedAt: now, tokenVersion: { increment: 1 } } });
      // Qurilma nomi, IP, push tokeni, keshlangan javoblar va ulanish kodlari — shaxsiy iz; yozuvlar kerak emas.
      await tx.schoolStaffSession.deleteMany({ where: { staffId } });
      await tx.schoolStaffActivationCode.deleteMany({ where: { staffId } });
      await tx.schoolIdempotencyKey.deleteMany({ where: { staffId } });
      // Tabel yozuvlari qoladi, erkin izoh (sabab) — yo'q. Faol karta bloklanadi: egasiz karta kioskda ishlamasin.
      await tx.schoolStaffDay.updateMany({ where: { staffId, note: { not: null } }, data: { note: null } });
      await tx.schoolStaffCard.updateMany({ where: { staffId, status: 'ACTIVE' }, data: { status: 'BLOCKED', blockedAt: now, blockedReason: FORMER_STAFF_NAME } });
      // Jurnal: amal va vaqt qoladi; kim — «Sobiq xodim», IP va xodim haqidagi tafsilot (oldin / keyin) o'chadi.
      await tx.schoolAuditLog.updateMany({ where: { schoolId, actorId: staffId }, data: { actorName: FORMER_STAFF_NAME, ip: null } });
      await tx.schoolAuditLog.updateMany({
        where: { schoolId, entityId: staffId },
        data: { summary: FORMER_STAFF_NAME, params: { name: FORMER_STAFF_NAME }, before: Prisma.DbNull, after: Prisma.DbNull },
      });
      await tx.schoolStaffNotification.updateMany({
        where: { schoolId, kind: STAFF_DELETION_KIND, params: { path: ['staffId'], equals: staffId } },
        data: { params: { name: FORMER_STAFF_NAME, staffId } },
      });
      await this.audit.writeExternal(
        schoolId,
        SYSTEM_ACTOR,
        { module: 'STAFF', action: 'staff.anonymize', summary: FORMER_STAFF_NAME, entityId: staffId, params: { name: FORMER_STAFF_NAME } },
        tx,
      );
      return true;
    }, { timeout: ANONYMIZE_TX_TIMEOUT_MS });
  }
}

/**
 * Ism nusxa sifatida yozilgan joylar (xodimga bog'lanmagan): dars jadvalidagi o'qituvchi ismi va xodim modulidagi boshqa
 * yozuvlar haqidagi jurnal (masalan, karta biriktirish — `entityId` karta). Aniq ism bo'yicha — maktabda shu ismli
 * boshqa xodim bo'lsa tegilmaydi (uning yozuvlarini buzmaslik uchun).
 */
async function scrubNameSnapshots(tx: Prisma.TransactionClient, schoolId: string, staffId: string, fullName: string): Promise<void> {
  const namesakes = await tx.schoolStaff.count({ where: { schoolId, fullName, id: { not: staffId } } });
  if (namesakes > 0 || fullName === FORMER_STAFF_NAME) return;
  await tx.schoolTimetableLesson.updateMany({ where: { schoolId, teacherName: fullName }, data: { teacherName: FORMER_STAFF_NAME } });
  await tx.$executeRaw`
    UPDATE school_audit_logs
       SET summary = ${FORMER_STAFF_NAME},
           params = jsonb_set(params, '{name}', to_jsonb(${FORMER_STAFF_NAME}::text)),
           "before" = NULL,
           "after" = NULL
     WHERE school_id = ${schoolId} AND module = 'STAFF' AND params->>'name' = ${fullName}`;
}

/** Anonimlashtirilgan xodim: ism o'rnida «Sobiq xodim», aloqa / rasm / kirish ma'lumoti yo'q. Rol va sinflar — tarix uchun. */
const ANONYMIZED_FIELDS = {
  fullName: FORMER_STAFF_NAME,
  // «Vaqtincha to'xtatish» sababi — erkin matn (shaxsiy bo'lishi mumkin).
  suspendedReason: null,
  suspendedAt: null,
  position: '',
  phone: '',
  email: '',
  photo: null,
  portrait: null,
  username: null,
  passwordHash: null,
  mustChangePassword: false,
  failedLogins: 0,
  lockedUntil: null,
  lastLoginAt: null,
  totpSecret: null,
  totpLastStep: null,
  totpEnabled: false,
  language: 'uz',
} satisfies Prisma.SchoolStaffUpdateInput;

async function lockStaff(tx: Prisma.TransactionClient, schoolId: string, id: string): Promise<SchoolStaff | null> {
  await tx.$queryRaw`SELECT id FROM school_staff WHERE id = ${id} AND school_id = ${schoolId} FOR UPDATE`;
  return tx.schoolStaff.findFirst({ where: { id, schoolId } });
}
