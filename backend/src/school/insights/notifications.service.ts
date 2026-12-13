// Bildirishnomalar markazi: saqlangan signallar (xavfsizlik, test yakunlandi)
// + jadvallardan hisoblanadigan ochiq holatlar (erta ketish, to'lov
// tekshiruvi, Bola ovozi, yuborilgan xabar, favqulodda rejim, «darsda yo'q»). Id'lar
// barqaror — "o'qildi" holati qayta hisoblashda ham saqlanadi.

import { Injectable } from '@nestjs/common';
import { Prisma, SchoolStaffRole } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { SchoolPermission } from '../auth/permissions';
import { actorCan, allowedClassIds, assertCan, classScopeWhere, isSchoolWide, SchoolActor } from '../auth/school-actor';
import { DATA_DELETION_NOTIFICATION_KIND } from '../../modules/data-deletion/data-deletion-purge';
import { CHILD_RECOVERY_NOTIFICATION_KIND } from '../../modules/child-auth/child-auth.constants';
import { CARE_TOPIC_LABELS } from '../care/care-labels';
import { topicLabel } from '../parent-connect/parent-connect.labels';
import { audienceTouchesScope, loadRoster, toAudience } from '../comms/comms-roster';
import { RETURNED_KIND, STEPPED_OUT_KIND } from '../attendance/attendance-movement.service';
import { AttendanceClock } from '../attendance/attendance-time';
import { GUARDIAN_REVIEW_KIND, LINK_CORRECTION_KIND, LINK_REQUESTS_HREF, LINK_REVIEW_KIND } from '../students/link-notification-ids';
import { emergencyLive } from '../school-mode/school-mode-store';
import { TEACHER_DATA_ISSUE_KIND } from '../me/me.schemas';
import { STAFF_DELETION_KIND } from '../staff/staff-deletion.service';
import { STAFF_ANNOUNCEMENT_KIND } from '../leader-mobile/leader-announcement-kind';
import { parseOrThrow } from '../common/school-zod';
import { feedQuerySchema, markReadInputSchema, READ_ALL_KEY, readKeyOf, withReadFlags } from './notification-reads';

export const FEED_LIMIT = 30;
/** Alohida «o'qildi» belgilari shuncha vaqt saqlanadi (lentadan allaqachon tushib ketgan bo'ladi). */
const READ_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
/**
 * Ulanish so'rovlari ommaviy bo'lishi mumkin (birinchi kunlar): lentani to'ldirib, erta ketish va favqulodda
 * rejimni siqib chiqarmasligi uchun har tur bo'yicha eng yangi shuncha tasi ko'rsatiladi (to'liq navbat — so'rovlar sahifasida).
 */
export const LINK_FEED_PER_KIND = 10;
const LINK_KINDS: ReadonlySet<string> = new Set([LINK_REVIEW_KIND, LINK_CORRECTION_KIND, GUARDIAN_REVIEW_KIND]);
/** Harakat bildirishnomasi bosilganda — bugungi davomat. */
const ATTENDANCE_HREF = '/attendance';
/**
 * «Darsda yo'q» (TZ U39) — navbatchi, sinf rahbari va rahbariyat lentasida (ochiq ziddiyat bor ekan). Fan o'qituvchisiga
 * emas: bolani sinf rahbari va navbatchi aniqlaydi.
 */
const NOT_IN_CLASS_ROLES: ReadonlySet<SchoolStaffRole> = new Set(['ADMIN', 'DIRECTOR', 'ACADEMIC_DEPUTY', 'DUTY', 'HOMEROOM']);
const MESSAGE_WINDOW_MS = 3 * 24 * 3_600_000;
const SUBJECT_MAX = 90;
const STORED_LIMIT = 200;
/**
 * Rahbar telefoni (TZ U52) — saqlangan bildirishnomalardan faqat telefonda ish ko'rsa bo'ladiganlari, rahbar to'plamidagi
 * ruxsat bilan. Psixologik, g'amxo'rlik, xavfsizlik signali va panel ishlari (ulanish so'rovlari, ma'lumot o'chirish,
 * kirishni tiklash, jadval xatosi) telefonga hech qachon chiqmaydi.
 */
const LEADER_STORED_KINDS: ReadonlyArray<readonly [string, SchoolPermission]> = [
  [STEPPED_OUT_KIND, 'attendance.view'],
  [RETURNED_KIND, 'attendance.view'],
  [STAFF_DELETION_KIND, 'staff.manage'],
];

export type NotificationKind =
  | 'SAFETY_SIGNAL'
  | 'TEST_COMPLETED'
  | 'LINK_REVIEW'
  | 'LINK_CORRECTION'
  | 'GUARDIAN_REVIEW'
  | 'EARLY_EXIT_PENDING'
  | 'VERIFICATION_OPEN'
  | 'CARE_NEW'
  | 'CARE_URGENT'
  | 'MESSAGE_SENT'
  | 'EMERGENCY'
  | 'DATA_DELETION_REQUEST'
  | 'CHILD_RECOVERY_REQUEST'
  | 'PARENT_MESSAGE'
  | 'STUDENT_STEPPED_OUT'
  | 'STUDENT_RETURNED'
  | 'STUDENT_NOT_IN_CLASS'
  | 'STAFF_DELETION_REQUEST'
  | 'TEACHER_DATA_ISSUE'
  | 'STAFF_ANNOUNCEMENT';
type Localized = { uz: string; ru: string };

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  at: string;
  tone: 'destructive' | 'warning' | 'info' | 'success';
  params: Record<string, string | number>;
  subject: Localized | null;
  href: string | null;
}

export const NOTIFICATION_TONES: Record<NotificationKind, NotificationItem['tone']> = {
  SAFETY_SIGNAL: 'destructive',
  TEST_COMPLETED: 'success',
  LINK_REVIEW: 'warning',
  LINK_CORRECTION: 'warning',
  GUARDIAN_REVIEW: 'warning',
  EARLY_EXIT_PENDING: 'warning',
  VERIFICATION_OPEN: 'info',
  CARE_NEW: 'info',
  CARE_URGENT: 'destructive',
  MESSAGE_SENT: 'success',
  EMERGENCY: 'destructive',
  DATA_DELETION_REQUEST: 'warning',
  CHILD_RECOVERY_REQUEST: 'warning',
  PARENT_MESSAGE: 'info',
  STUDENT_STEPPED_OUT: 'warning',
  STUDENT_RETURNED: 'success',
  STUDENT_NOT_IN_CLASS: 'warning',
  STAFF_DELETION_REQUEST: 'warning',
  TEACHER_DATA_ISSUE: 'warning',
  STAFF_ANNOUNCEMENT: 'info',
};

/** Erkin matn (sabab, xabar) — ikkala tilda bir xil, qisqartirilgan. */
function plain(text: string | null | undefined): Localized | null {
  const value = text?.trim();
  if (!value) return null;
  const short = value.length > SUBJECT_MAX ? `${value.slice(0, SUBJECT_MAX - 1)}…` : value;
  return { uz: short, ru: short };
}

const item = (kind: NotificationKind, id: string, at: Date, rest: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  kind,
  at: at.toISOString(),
  tone: NOTIFICATION_TONES[kind],
  params: {},
  subject: null,
  href: null,
  ...rest,
});

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
  ) {}

  /**
   * Rol va doiraga mos lenta: eng yangilari birinchi, ko'pi bilan 30 ta; har birida `read` (TZ U44 — panel va ilova uchun
   * umumiy). `?since` — faqat shu paytdan keyingilari (ilova yangilanishi uchun).
   */
  async feed(actor: SchoolActor, query: unknown = {}, now = new Date()): Promise<(NotificationItem & { read: boolean })[]> {
    assertCan(actor, 'dashboard.view');
    const { since } = parseOrThrow(feedQuerySchema, query ?? {});
    const [items, reads] = await Promise.all([this.items(actor, now), this.prisma.schoolNotificationRead.findMany({ where: { staffId: actor.staffId } })]);
    const readAllAt = reads.find((r) => r.key === READ_ALL_KEY)?.readAt ?? null;
    const keys = new Set(reads.filter((r) => r.key !== READ_ALL_KEY).map((r) => r.key));
    const flagged = withReadFlags(items, keys, readAllAt);
    return since ? flagged.filter((n) => Date.parse(n.at) > Date.parse(since)) : flagged;
  }

  /** Bir nechta bildirishnoma o'qildi (`id` + `at`); takror — zararsiz. Juda eski alohida belgilar tozalanadi. */
  async markRead(actor: SchoolActor, body: unknown, now = new Date()): Promise<{ read: number }> {
    assertCan(actor, 'dashboard.view');
    const { items } = parseOrThrow(markReadInputSchema, body ?? {});
    const keys = [...new Set(items.map(readKeyOf))];
    await this.prisma.$transaction([
      this.prisma.schoolNotificationRead.createMany({ data: keys.map((key) => ({ staffId: actor.staffId, key, readAt: now })), skipDuplicates: true }),
      this.prisma.schoolNotificationRead.deleteMany({
        where: { staffId: actor.staffId, key: { not: READ_ALL_KEY }, readAt: { lt: new Date(now.getTime() - READ_RETENTION_MS) } },
      }),
    ]);
    return { read: keys.length };
  }

  /** «Hammasini o'qildi»: shu paytgacha bo'lganlarning hammasi; alohida belgilar endi keraksiz — o'chiriladi. */
  async markAllRead(actor: SchoolActor, now = new Date()): Promise<{ readAt: string }> {
    assertCan(actor, 'dashboard.view');
    await this.prisma.$transaction([
      this.prisma.schoolNotificationRead.upsert({
        where: { staffId_key: { staffId: actor.staffId, key: READ_ALL_KEY } },
        create: { staffId: actor.staffId, key: READ_ALL_KEY, readAt: now },
        update: { readAt: now },
      }),
      this.prisma.schoolNotificationRead.deleteMany({ where: { staffId: actor.staffId, key: { not: READ_ALL_KEY } } }),
    ]);
    return { readAt: now.toISOString() };
  }

  private async items(actor: SchoolActor, now: Date): Promise<NotificationItem[]> {
    const groups = await Promise.all([
      this.stored(actor),
      this.earlyExits(actor, now),
      this.verifications(actor),
      this.care(actor),
      this.messages(actor, now),
      this.emergency(actor),
      this.parentMessages(actor),
      this.notInClass(actor),
    ]);
    // Bir xil id: saqlangan (nishonlangan) bildirishnoma hisoblanganidan ustun — `groups` tartibida birinchi.
    const unique = new Map<string, NotificationItem>();
    for (const n of groups.flat()) if (!unique.has(n.id)) unique.set(n.id, n);
    return [...unique.values()]
      .filter((n) => n.kind === 'EMERGENCY' || Date.parse(n.at) <= now.getTime())
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id))
      .slice(0, FEED_LIMIT);
  }

  /**
   * Foydalanuvchi ko'ra oladigan saqlangan bildirishnomalar (rol bo'yicha, TZ P14):
   * - nishonlangan (`staffIds` da shu xodim) — oluvchi yozish paytida ruxsat bo'yicha tanlangan; o'qishda qo'shimcha
   *   to'siq — sinfi xodim ishlaydigan sinflardan biri (dars yuklamasi yoki rahbarlik);
   * - rolga umumiy (`staffIds` bo'sh) — sinfga bog'langan bo'lsa, faqat o'z (rahbarlik) sinflari: bu turlar sinf
   *   rahbarlariga mo'ljallangan.
   */
  storedWhere(actor: SchoolActor): Prisma.SchoolStaffNotificationWhereInput {
    // Rahbar e'loni xodimlarga (TZ U56) — faqat oluvchiga, telefonda ham panelda ham, sinfga bog'lanmagan (telefondagi
    // «sinfsiz yo'q» qoidasidan yagona istisno).
    const announcement: Prisma.SchoolStaffNotificationWhereInput = { schoolId: actor.schoolId, kind: STAFF_ANNOUNCEMENT_KIND, staffIds: { has: actor.staffId } };
    return { OR: [this.roleWhere(actor), announcement] };
  }

  private roleWhere(actor: SchoolActor): Prisma.SchoolStaffNotificationWhereInput {
    // Rahbar telefoni: butun maktab (veb kabi), lekin faqat ruxsatli turlar (allowlist).
    if (actor.channel === 'MOBILE' && actor.leader === true) {
      const kinds = LEADER_STORED_KINDS.filter(([, permission]) => actorCan(actor, permission)).map(([kind]) => kind);
      return {
        schoolId: actor.schoolId,
        roles: { has: actor.role },
        kind: { in: kinds },
        OR: [{ staffIds: { has: actor.staffId } }, { staffIds: { isEmpty: true } }],
      };
    }
    const wide = isSchoolWide(actor);
    // Telefonda maktab miqyosidagi (sinfsiz) bildirishnoma hech qachon yo'q (TZ U07): faqat o'z sinflariga bog'langanlari.
    const mobile = actor.channel === 'MOBILE';
    const inClasses = (ids: string[]) =>
      wide ? [] : mobile ? [{ classIds: { hasSome: ids } }] : [{ OR: [{ classIds: { isEmpty: true } }, { classIds: { hasSome: ids } }] }];
    const working = [...new Set([...actor.teachingClassIds, ...actor.homeroomClassIds])];
    return {
      schoolId: actor.schoolId,
      roles: { has: actor.role },
      OR: [
        { AND: [{ staffIds: { has: actor.staffId } }, ...inClasses(working)] },
        { AND: [{ staffIds: { isEmpty: true } }, ...inClasses(actor.homeroomClassIds)] },
      ],
    };
  }

  private async stored(actor: SchoolActor): Promise<NotificationItem[]> {
    const rows = await this.prisma.schoolStaffNotification.findMany({
      where: this.storedWhere(actor),
      orderBy: { at: 'desc' },
      take: STORED_LIMIT,
    });
    // Rahbar e'loni yuboruvchisi — id bo'yicha hozirgi ism (o'chirilgan hisob — anonimlashtirilgan ism).
    const senderIds = [
      ...new Set(rows.filter((n) => n.kind === STAFF_ANNOUNCEMENT_KIND).map((n) => String((n.params as Record<string, unknown> | null)?.byStaffId ?? ''))),
    ].filter(Boolean);
    const senders = senderIds.length
      ? new Map((await this.prisma.schoolStaff.findMany({ where: { schoolId: actor.schoolId, id: { in: senderIds } }, select: { id: true, fullName: true } })).map((r) => [r.id, r.fullName]))
      : new Map<string, string>();
    const linkSeen = new Map<string, number>();
    const visible = rows.filter((n) => {
      if (!LINK_KINDS.has(n.kind)) return true;
      const count = (linkSeen.get(n.kind) ?? 0) + 1;
      linkSeen.set(n.kind, count);
      return count <= LINK_FEED_PER_KIND;
    });
    return visible.map((n) => {
      // Ulanish so'rovlari (K2) — faqat o'quvchi ismi va sinf nomi: bola ismi, kod va izoh hech qachon.
      if (n.kind === LINK_REVIEW_KIND || n.kind === LINK_CORRECTION_KIND || n.kind === GUARDIAN_REVIEW_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const params = { studentName: String(stored.studentName ?? ''), className: String(stored.className ?? '') };
        return item(n.kind, n.id, n.at, { params, href: LINK_REQUESTS_HREF });
      }
      // Bola ovozi (shoshilinch / eskalatsiya) — ism va matnsiz: sinf nomi va mavzu yorlig'i xolos.
      if (n.kind === 'CARE_URGENT' || n.kind === 'CARE_NEW') {
        const params = (n.params ?? {}) as Record<string, string | number>;
        return item(n.kind, n.id, n.at, { params, subject: (n.subject as Localized | null) ?? null, href: n.href });
      }
      // Ma'lumot o'chirish so'rovi — faqat o'quvchi ismi va sinf nomi (boshqa hech narsa).
      if (n.kind === DATA_DELETION_NOTIFICATION_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const params = { studentName: String(stored.studentName ?? ''), className: String(stored.className ?? '') };
        return item('DATA_DELETION_REQUEST', n.id, n.at, { params });
      }
      // Kirish maʼlumotlarini tiklash so'rovi — faqat o'quvchi ismi va sinf nomi; `href` — shu o'quvchi kartasining «Kirish» bo'limi.
      if (n.kind === CHILD_RECOVERY_NOTIFICATION_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const params = { studentName: String(stored.studentName ?? ''), className: String(stored.className ?? '') };
        return item('CHILD_RECOVERY_REQUEST', n.id, n.at, { params, href: n.href });
      }
      // Dars vaqtida maktabdan chiqdi / qaytdi (karta) — o'quvchi ismi, sinf va vaqt.
      if (n.kind === STEPPED_OUT_KIND || n.kind === RETURNED_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const params = { studentName: String(stored.studentName ?? ''), className: String(stored.className ?? ''), time: String(stored.time ?? '') };
        return item(n.kind, n.id, n.at, { params, href: ATTENDANCE_HREF });
      }
      // Rahbar e'loni xodimlarga (TZ U56) — sarlavha, matn, kim yubordi; shoshilinchi ajralib turadi.
      if (n.kind === STAFF_ANNOUNCEMENT_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const urgent = stored.urgent === 1;
        const byName = senders.get(String(stored.byStaffId ?? '')) ?? '';
        const params = { title: String(stored.title ?? ''), body: String(stored.body ?? ''), byName, urgent: urgent ? 1 : 0 };
        return item('STAFF_ANNOUNCEMENT', n.id, n.at, { params, subject: plain(params.title), tone: urgent ? 'warning' : 'info' });
      }
      // Xodim hisobini o'chirish so'rovi (TZ U08) — faqat ism; bosilganda xodimlar ro'yxati.
      if (n.kind === STAFF_DELETION_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        return item('STAFF_DELETION_REQUEST', n.id, n.at, { params: { name: String(stored.name ?? '') }, href: n.href });
      }
      // O'qituvchining jadval / dars yuklamasi xatosi haqidagi xabari (TZ U11) — ism, sinf, tur va izoh.
      if (n.kind === TEACHER_DATA_ISSUE_KIND) {
        const stored = (n.params ?? {}) as Record<string, unknown>;
        const params = {
          name: String(stored.name ?? ''),
          className: String(stored.className ?? ''),
          issue: String(stored.issue ?? ''),
          note: String(stored.note ?? ''),
        };
        return item('TEACHER_DATA_ISSUE', n.id, n.at, { params, subject: plain(params.note), href: n.href });
      }
      const kind = n.kind === 'SAFETY_SIGNAL' ? 'SAFETY_SIGNAL' : 'TEST_COMPLETED';
      // Xavfsizlik signalida ism / matn HECH QACHON yo'q.
      if (kind === 'SAFETY_SIGNAL') return item(kind, n.id, n.at, { href: n.href });
      const params = (n.params ?? {}) as Record<string, string | number>;
      const count = Number(params.count);
      return item(kind, n.id, n.at, {
        params: { ...params, count: Number.isFinite(count) && count > 0 ? count : 1 },
        subject: (n.subject as Localized | null) ?? null,
        href: n.href,
      });
    });
  }

  /**
   * Ro'yxat bilan bir xil: tarix ruxsatisiz (navbatchi) — faqat bugungi; sabab — faqat `attendance.earlyExit` egasiga.
   * Telefonda (`AttendanceEarlyExitService.list` kabi) — faqat bugungi; rahbar bo'lmasa faqat erta ketishni hal qiladigan
   * (rahbarlik) sinflar; oilaning sababi har qatorda — faqat shu sinfda hal qila oladigan xodimga.
   */
  private async earlyExits(actor: SchoolActor, now: Date): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'attendance.view')) return [];
    const mobile = actor.channel === 'MOBILE';
    const scope = mobile && actor.leader !== true ? 'attendance.earlyExit' : 'attendance.view';
    const onlyToday = mobile || !actorCan(actor, 'attendance.history');
    // `null` — hamma sinfda; panelda avvalgidek ruxsatning o'zi bo'yicha.
    const reasonClassIds = mobile ? allowedClassIds(actor, 'attendance.earlyExit') : actorCan(actor, 'attendance.earlyExit') ? null : [];
    const showReason = (classId: string | null) => reasonClassIds === null || (classId !== null && reasonClassIds.includes(classId));
    const exits = await this.prisma.schoolEarlyExit.findMany({
      where: { schoolId: actor.schoolId, status: 'PENDING', ...classScopeWhere(actor, scope), ...(onlyToday && { date: tashkentDay(now) }) },
      orderBy: { requestedAt: 'desc' },
      take: FEED_LIMIT,
    });
    const [students, classes] = await this.names(actor.schoolId, exits.map((e) => e.studentId));
    return exits.map((e) =>
      item('EARLY_EXIT_PENDING', `exit:${e.id}`, e.requestedAt, {
        params: { name: students.get(e.studentId) ?? '—', className: (e.classId && classes.get(e.classId)) || '', time: e.time },
        subject: showReason(e.classId) ? plain(e.reason) : null,
        href: '/attendance/early-exit',
      }),
    );
  }

  /**
   * «Darsda yo'q» (TZ U39): bugungi ochiq ziddiyat — eshikdan kirgan, lekin 1-dars yo'qlamasida darsda yo'q. Hal bo'lsa,
   * lentadan tushadi. Kun — davomat soati bo'yicha.
   */
  private async notInClass(actor: SchoolActor): Promise<NotificationItem[]> {
    if (!NOT_IN_CLASS_ROLES.has(actor.role) || !actorCan(actor, 'attendance.view')) return [];
    const rows = await this.prisma.schoolAttendanceConflict.findMany({
      where: {
        schoolId: actor.schoolId,
        date: tashkentDay(this.clock.now()),
        kind: 'NOT_IN_CLASS',
        status: 'OPEN',
        ...classScopeWhere(actor, 'attendance.view'),
      },
      orderBy: { at: 'desc' },
      take: FEED_LIMIT,
    });
    if (rows.length === 0) return [];
    const [students, classes] = await this.names(actor.schoolId, rows.map((c) => c.studentId));
    return rows.map((c) =>
      item('STUDENT_NOT_IN_CLASS', `nic:${c.id}`, c.at, {
        params: { studentName: students.get(c.studentId) ?? '—', className: (c.classId && classes.get(c.classId)) || '', time: c.time },
        href: ATTENDANCE_HREF,
      }),
    );
  }

  private async verifications(actor: SchoolActor): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'payments.manage')) return [];
    const rows = await this.prisma.schoolVerificationRequest.findMany({
      where: { schoolId: actor.schoolId, status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: FEED_LIMIT,
    });
    const guardians = await this.prisma.schoolGuardian.findMany({
      where: { schoolId: actor.schoolId, id: { in: rows.map((r) => r.guardianId) } },
      select: { id: true, fullName: true },
    });
    const name = new Map(guardians.map((g) => [g.id, g.fullName]));
    return rows.map((v) =>
      item('VERIFICATION_OPEN', `ver:${v.id}`, v.createdAt, {
        params: { name: name.get(v.guardianId) ?? '—' },
        subject: plain(v.message),
        href: '/reminders/verifications',
      }),
    );
  }

  /** Bola ovozi: faqat psixolog. Ism yo'q — sinf va mavzu. */
  private async care(actor: SchoolActor): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'care.individual')) return [];
    const rows = await this.prisma.schoolCareRequest.findMany({
      where: { schoolId: actor.schoolId, status: 'NEW' },
      orderBy: { createdAt: 'desc' },
      take: FEED_LIMIT,
    });
    const [, classes] = await this.names(actor.schoolId, []);
    return rows.map((r) => {
      const kind = r.urgency === 'URGENT' ? 'CARE_URGENT' : 'CARE_NEW';
      return item(kind, `care:${r.id}`, r.createdAt, {
        params: { className: (r.classId && classes.get(r.classId)) || '' },
        subject: CARE_TOPIC_LABELS[r.topic] ?? CARE_TOPIC_LABELS.OTHER!,
        href: `/care/requests/view?id=${r.id}`,
      });
    });
  }

  private async messages(actor: SchoolActor, now: Date): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'messages.view')) return [];
    const sent = await this.prisma.schoolAnnouncement.findMany({
      where: { schoolId: actor.schoolId, status: 'SENT', sentAt: { gte: new Date(now.getTime() - MESSAGE_WINDOW_MS) } },
      orderBy: { sentAt: 'desc' },
    });
    if (sent.length === 0) return [];
    const roster = allowedClassIds(actor, 'messages.view') ? await loadRoster(this.prisma, actor.schoolId) : null;
    return sent
      .filter((a) => !roster || audienceTouchesScope(actor, 'messages.view', roster, toAudience(a.audience)))
      .map((a) =>
        item('MESSAGE_SENT', `ann:${a.id}`, a.sentAt ?? a.updatedAt, {
          params: { title: a.title, recipients: a.recipients },
          href: '/messages',
        }),
      );
  }

  /**
   * Ota-onadan o'qilmagan xabar — FAQAT qabul qiluvchi xodimga (yozishma maxfiy). Id oxirgi xabar
   * vaqtini o'z ichiga oladi: yangi xabar "o'qilgan" bildirishnomani qayta faollashtiradi.
   */
  private async parentMessages(actor: SchoolActor): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'inbox.parents')) return [];
    const threads = await this.prisma.schoolParentThread.findMany({
      where: { schoolId: actor.schoolId, staffId: actor.staffId, staffUnread: { gt: 0 } },
      orderBy: { lastMessageAt: 'desc' },
      take: FEED_LIMIT,
      include: { student: { select: { firstName: true, lastName: true, class: { select: { name: true } } } } },
    });
    if (threads.length === 0) return [];
    const topics = await this.prisma.schoolParentMessage.findMany({
      where: { threadId: { in: threads.map((t) => t.id) }, author: 'PARENT', topic: { not: null } },
      orderBy: [{ threadId: 'asc' }, { createdAt: 'desc' }],
      distinct: ['threadId'],
      select: { threadId: true, topic: true },
    });
    const topicOf = new Map(topics.map((t) => [t.threadId, t.topic]));
    return threads.map((t) =>
      item('PARENT_MESSAGE', `pmsg:${t.id}:${t.lastMessageAt.getTime()}`, t.lastMessageAt, {
        params: { name: `${t.student.lastName} ${t.student.firstName}`, className: t.student.class?.name ?? '', count: t.staffUnread },
        subject: topicLabel(topicOf.get(t.id)),
        href: `/inbox?thread=${t.id}`,
      }),
    );
  }

  private async emergency(actor: SchoolActor): Promise<NotificationItem[]> {
    if (!actorCan(actor, 'schoolMode.view')) return [];
    const e = await this.prisma.schoolEmergency.findUnique({ where: { schoolId: actor.schoolId } });
    if (!e || !emergencyLive(e)) return [];
    const allowed = allowedClassIds(actor, 'schoolMode.view');
    if (allowed && e.scope === 'CLASS' && !e.classIds.some((id) => allowed.includes(id))) return [];
    const at = e.at ?? e.updatedAt;
    return [item('EMERGENCY', `emg:${at.toISOString()}`, at, { subject: plain(e.reason), href: '/school-mode' })];
  }

  private async names(schoolId: string, studentIds: string[]): Promise<[Map<string, string>, Map<string, string>]> {
    const [students, classes] = await Promise.all([
      studentIds.length
        ? this.prisma.schoolStudent.findMany({ where: { schoolId, id: { in: studentIds } }, select: { id: true, lastName: true, firstName: true } })
        : [],
      this.prisma.schoolClass.findMany({ where: { schoolId }, select: { id: true, name: true } }),
    ]);
    return [new Map(students.map((s) => [s.id, `${s.lastName} ${s.firstName}`])), new Map(classes.map((c) => [c.id, c.name]))];
  }
}
