// Xodim pushi (TZ P17): «Parvoz Ustoz» telefonlariga — sessiyaga bog'langan FCM tokenlar orqali, `FcmService.sendPush`
// ustida (ota-ona ilovalari bilan bitta Firebase loyihasi). Yopilgan sessiyaga oddiy push hech qachon ketmaydi — unga
// faqat bir martalik tozalash xabari (`STAFF_SESSION_WIPE`, ma'lumotli, ekranda ko'rinmaydi): ilova tokenlar, kesh va
// rasmlarni o'chiradi (TZ U06). Xabarda sessiya identifikatori bor — ilova faqat O'Z joriy sessiyasiga tegishlisini bajaradi
// (o'sha telefonda qayta ulanganda eski sessiyaning xabari yangisini o'chirmaydi).

import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { FcmService, PushPayload } from '../../common/fcm/fcm.service';
import { PrismaService } from '../../common/database/prisma.service';
import { NotifLang, toNotifLang } from '../../common/i18n/notification-i18n';
import { SchoolActor } from '../auth/school-actor';
import { parseOrThrow } from '../common/school-zod';

export const STAFF_SESSION_WIPE = 'STAFF_SESSION_WIPE';

const registerSchema = z.object({
  token: z.string().trim().min(1).max(4096),
  language: z.enum(['uz', 'ru', 'en']).optional(),
});

@Injectable()
export class StaffPushService {
  private readonly logger = new Logger(StaffPushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcm: FcmService,
  ) {}

  /**
   * Ilova FCM tokenini joriy MOBILE sessiyaga yozadi (va xohlasa xodim tilini). Shu token boshqa sessiyada bo'lsa
   * (ilova qayta o'rnatilgan / qayta ulangan) — u yerdan olinadi: bitta telefonga ikki xil sessiya xabari bormaydi.
   */
  async register(actor: SchoolActor, input: unknown): Promise<void> {
    if (actor.channel !== 'MOBILE') throw new ForbiddenException({ code: 'MOBILE_ONLY', message: 'Push tokens belong to the mobile app' });
    const data = parseOrThrow(registerSchema, input);
    await this.prisma.$transaction(async (tx) => {
      await tx.schoolStaffSession.updateMany({ where: { pushToken: data.token, id: { not: actor.sessionId } }, data: { pushToken: null } });
      await tx.schoolStaffSession.update({ where: { id: actor.sessionId }, data: { pushToken: data.token } });
      if (data.language) await tx.schoolStaff.update({ where: { id: actor.staffId }, data: { language: data.language } });
    });
  }

  /**
   * Xodimning faol telefoniga push (matn — xodim tilida). Yaroqsiz token o'chiriladi. Natija — yetkazilganlar soni.
   * Bu yetkazish dispetcherining (P18: sokin soatlar, keyingi tanaffus) asosi — to'g'ridan-to'g'ri chaqirmang.
   */
  async sendToStaff(staffId: string, payloadFor: (lang: NotifLang) => PushPayload): Promise<number> {
    return (await this.deliverToStaff(staffId, payloadFor)).sent;
  }

  /**
   * `sendToStaff` ning batafsil natijasi (dispetcher uchun): `tokens` — faol telefonlar soni (0 — telefon ulanmagan, qayta
   * urinish befoyda), `sent` — FCM qabul qilgani (0 bo'lsa va telefon bor — vaqtinchalik xato, qayta urinish kerak).
   * FCM xatosi tashqariga chiqadi (chaqiruvchi qayta urinadi).
   */
  async deliverToStaff(staffId: string, payloadFor: (lang: NotifLang) => PushPayload): Promise<{ tokens: number; sent: number }> {
    const staff = await this.prisma.schoolStaff.findUnique({
      where: { id: staffId },
      select: {
        language: true,
        active: true,
        sessions: { where: { channel: 'MOBILE', revokedAt: null, expiresAt: { gt: new Date() }, pushToken: { not: null } }, select: { pushToken: true } },
      },
    });
    const tokens = (staff?.active ? staff.sessions : []).map((s) => s.pushToken).filter((t): t is string => Boolean(t));
    if (!staff || tokens.length === 0) return { tokens: 0, sent: 0 };
    const result = await this.fcm.sendPush(tokens, payloadFor(toNotifLang(staff.language)));
    if (result.invalidTokens.length > 0) {
      await this.prisma.schoolStaffSession.updateMany({ where: { pushToken: { in: result.invalidTokens } }, data: { pushToken: null } });
    }
    return { tokens: tokens.length, sent: result.sent };
  }

  /**
   * Xodimning yopilgan, lekin tokeni hali turgan sessiyalariga bir martalik tozalash xabari; yuborilgach token o'chiriladi
   * (takror yuborilmaydi). Sessiya yopiladigan har joyda chaqiriladi. Best-effort: xato faqat jurnalga — telefon baribir
   * keyingi aloqada `SESSION_REVOKED` oladi va tozalanadi.
   */
  async wipeRevoked(staffId: string): Promise<void> {
    try {
      const sessions = await this.prisma.schoolStaffSession.findMany({
        where: { staffId, channel: 'MOBILE', revokedAt: { not: null }, pushToken: { not: null } },
        select: { id: true, pushToken: true },
      });
      for (const session of sessions) {
        await this.fcm.sendPush([session.pushToken!], {
          title: '',
          body: '',
          dataOnly: true,
          data: { type: STAFF_SESSION_WIPE, sessionId: session.id },
        });
      }
      if (sessions.length > 0) {
        await this.prisma.schoolStaffSession.updateMany({ where: { id: { in: sessions.map((s) => s.id) } }, data: { pushToken: null } });
      }
    } catch (error) {
      this.logger.warn(`staff session wipe push failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
