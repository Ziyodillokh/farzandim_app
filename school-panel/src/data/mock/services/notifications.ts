import { roleHas } from '@/auth/permissions';
import type { Localized, NotificationItem, NotificationKind, NotificationReadRef, NotificationTone, OpenRequests, ParentTopic, StaffNotification } from '@/data/contracts';
import { PARENT_TOPICS, ServiceError } from '@/data/contracts';
import { enums as ruEnums } from '@/i18n/ru/enums';
import { enums as uzEnums } from '@/i18n/uz/enums';
import { inbox as ruInbox } from '@/i18n/ru/inbox';
import { inbox as uzInbox } from '@/i18n/uz/inbox';
import { toIsoDate, toLocalIso } from '../calendar';
import { clockNow } from '../clock';
import { type Actor, allowedClassIds, assertCan, currentActor, inScope, latency } from '../context';
import { getTables, transact } from '../db';
import { studentName } from '../lookups';
import { notificationsFor } from '../notify';
import type { Tables } from '../tables';
import { audienceTouchesScope, timeOf } from './comms-shared';
import { parentUnreadOf } from './parent-thread-views';
import { liveEmergency } from '../school-mode-state';

/**
 * Bildirishnomalar markazi: saqlangan signallar (xavfsizlik, test yakunlandi) +
 * jadvallardan hisoblanadigan ochiq holatlar. Id'lar barqaror — "o'qildi" holati
 * qayta hisoblashda ham saqlanadi.
 */
export const FEED_LIMIT = 30;

/** Ota-ona murojaati mavzusi — ikkala tilda (bildirishnoma sarlavhasi). */
const PARENT_TOPIC_LABELS = Object.fromEntries(
  PARENT_TOPICS.map((topic) => [topic, { uz: uzInbox.topics[topic], ru: ruInbox.topics[topic] }]),
) as Record<ParentTopic, Localized>;
const MESSAGE_WINDOW_MS = 3 * 24 * 3_600_000;
const SUBJECT_MAX = 90;

export const NOTIFICATION_TONES: Record<NotificationKind, NotificationTone> = {
  SAFETY_SIGNAL: 'destructive',
  TEST_COMPLETED: 'success',
  EARLY_EXIT_PENDING: 'warning',
  VERIFICATION_OPEN: 'info',
  CARE_NEW: 'info',
  CARE_URGENT: 'destructive',
  MESSAGE_SENT: 'success',
  EMERGENCY: 'destructive',
  DATA_DELETION_REQUEST: 'warning',
  CHILD_RECOVERY_REQUEST: 'warning',
  LINK_REVIEW: 'warning',
  LINK_CORRECTION: 'warning',
  GUARDIAN_REVIEW: 'warning',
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

function classNames(t: Tables): Map<string, string> {
  return new Map(t.classes.map((c) => [c.id, c.name]));
}

/** Saqlangan bildirishnoma → element. Xavfsizlik signalida ism/matn HECH QACHON yo'q. */
function fromStored(n: StaffNotification): NotificationItem {
  if (n.kind === 'SAFETY_SIGNAL') {
    return { id: n.id, kind: n.kind, at: n.at, tone: NOTIFICATION_TONES.SAFETY_SIGNAL, params: {}, subject: null, href: n.href };
  }
  const count = Number(n.params.count);
  // Rahbar e'loni (TZ U56): shoshilinchi — ogohlantiruvchi rangda (backend bilan bir xil).
  const urgent = n.kind === 'STAFF_ANNOUNCEMENT' && n.params.urgent === 1;
  return {
    id: n.id,
    kind: n.kind,
    at: n.at,
    tone: urgent ? 'warning' : NOTIFICATION_TONES[n.kind],
    params: { ...n.params, count: Number.isFinite(count) && count > 0 ? count : 1 },
    subject: n.subject,
    href: n.href,
  };
}

function storedItems(t: Tables, actor: Actor): NotificationItem[] {
  return notificationsFor(t, actor).map(fromStored);
}

/** Backend bilan bir xil: tarix ruxsatisiz (navbatchi) — faqat bugungi; sabab — faqat `attendance.earlyExit` egasiga. */
function earlyExitItems(t: Tables, actor: Actor, now: Date): NotificationItem[] {
  if (!roleHas(actor.role, 'attendance.view')) return [];
  const onlyToday = !roleHas(actor.role, 'attendance.history');
  const showReason = roleHas(actor.role, 'attendance.earlyExit');
  const today = toIsoDate(now);
  const classes = classNames(t);
  const students = new Map(t.students.map((s) => [s.id, s]));
  return inScope(actor, 'attendance.view', t.earlyExits.filter((e) => e.status === 'PENDING' && (!onlyToday || e.date === today))).map((e) => {
    const student = students.get(e.studentId);
    return {
      id: `exit:${e.id}`,
      kind: 'EARLY_EXIT_PENDING',
      at: e.requestedAt,
      tone: NOTIFICATION_TONES.EARLY_EXIT_PENDING,
      params: { name: student ? studentName(student) : '—', className: classes.get(e.classId) ?? '', time: e.time },
      subject: showReason ? plain(e.reason) : null,
      href: '/attendance/early-exit',
    };
  });
}

function verificationItems(t: Tables, actor: Actor): NotificationItem[] {
  if (!roleHas(actor.role, 'payments.manage')) return [];
  const guardians = new Map(t.guardians.map((g) => [g.id, g.fullName]));
  return t.verifications
    .filter((v) => v.status === 'OPEN')
    .map((v) => ({
      id: `ver:${v.id}`,
      kind: 'VERIFICATION_OPEN',
      at: v.createdAt,
      tone: NOTIFICATION_TONES.VERIFICATION_OPEN,
      params: { name: guardians.get(v.guardianId) ?? '—' },
      subject: plain(v.message),
      href: '/reminders/verifications',
    }));
}

/** Bola ovozi: faqat `care.individual` (psixolog). Ism yo'q — sinf va mavzu. */
function careItems(t: Tables, actor: Actor): NotificationItem[] {
  if (!roleHas(actor.role, 'care.individual')) return [];
  const classes = classNames(t);
  return t.careRequests
    .filter((r) => r.status === 'NEW')
    .map((r) => {
      const kind = r.urgency === 'URGENT' ? 'CARE_URGENT' : 'CARE_NEW';
      return {
        id: `care:${r.id}`,
        kind,
        at: r.createdAt,
        tone: NOTIFICATION_TONES[kind],
        params: { className: classes.get(r.classId) ?? '' },
        subject: { uz: uzEnums.careTopicTag[r.topic], ru: ruEnums.careTopicTag[r.topic] },
        href: `/care/requests/view?id=${r.id}`,
      };
    });
}

function messageItems(t: Tables, actor: Actor, nowMs: number): NotificationItem[] {
  if (!roleHas(actor.role, 'messages.view')) return [];
  return t.announcements
    .filter((a) => {
      const sent = timeOf(a.sentAt);
      return a.status === 'SENT' && nowMs - sent <= MESSAGE_WINDOW_MS && audienceTouchesScope(actor, t, a.audience);
    })
    .map((a) => ({
      id: `ann:${a.id}`,
      kind: 'MESSAGE_SENT',
      at: a.sentAt ?? '',
      tone: NOTIFICATION_TONES.MESSAGE_SENT,
      params: { title: a.title, recipients: a.stats.recipients },
      subject: null,
      href: '/messages',
    }));
}

function emergencyItems(t: Tables, actor: Actor, now: Date): NotificationItem[] {
  const e = liveEmergency(t.emergency, now);
  if (!e.active || !roleHas(actor.role, 'schoolMode.view')) return [];
  const allowed = allowedClassIds(actor, 'schoolMode.view');
  if (allowed && e.scope === 'CLASS' && !e.classIds.some((id) => allowed.includes(id))) return [];
  const at = e.at ?? toLocalIso(now);
  return [{ id: `emg:${at}`, kind: 'EMERGENCY', at, tone: NOTIFICATION_TONES.EMERGENCY, params: {}, subject: plain(e.reason), href: '/school-mode' }];
}

/**
 * Ota-onadan o'qilmagan xabar — FAQAT qabul qiluvchi xodimga (id oxirgi xabar vaqti bilan: yangi xabar qayta faollashtiradi).
 * Rahbariyat javobi ota-ona xabari emas — bu yerda sanalmaydi (u faqat qutida o'qilmagan bo'lib ko'rinadi).
 */
function parentMessageItems(t: Tables, actor: Actor): NotificationItem[] {
  if (!roleHas(actor.role, 'inbox.parents')) return [];
  return (t.parentThreads ?? [])
    .filter((th) => th.staffId === actor.staffId && parentUnreadOf(th) > 0)
    .flatMap((th) => {
      const last = [...th.messages].reverse().find((m) => m.author === 'PARENT');
      const topic = [...th.messages].reverse().find((m) => m.author === 'PARENT' && m.topic)?.topic ?? 'OTHER';
      const student = t.students.find((s) => s.id === th.studentId);
      if (!last || !student) return [];
      return [
        {
          id: `pmsg:${th.id}:${Date.parse(last.createdAt) || 0}`,
          kind: 'PARENT_MESSAGE' as const,
          at: last.createdAt,
          tone: NOTIFICATION_TONES.PARENT_MESSAGE,
          params: { name: studentName(student), className: t.classes.find((c) => c.id === student.classId)?.name ?? '', count: parentUnreadOf(th) },
          subject: PARENT_TOPIC_LABELS[topic],
          href: `/inbox?thread=${th.id}`,
        },
      ];
    });
}

/**
 * Rol va doiraga mos lenta: eng yangilari birinchi, ko'pi bilan 30 ta. Demo
 * soatidan "keyingi" hodisalar (masalan, 09:10 dagi so'rov soat 07:45 da yoki
 * ertalab qayta boshlanganda qolganlari) vaqti kelguncha ko'rsatilmaydi.
 */
export function buildFeed(t: Tables, actor: Actor, now: Date): NotificationItem[] {
  const nowMs = now.getTime();
  const all: NotificationItem[] = [
    ...storedItems(t, actor),
    ...earlyExitItems(t, actor, now),
    ...verificationItems(t, actor),
    ...careItems(t, actor),
    ...messageItems(t, actor, nowMs),
    ...emergencyItems(t, actor, now),
    ...parentMessageItems(t, actor),
  ];
  const at = (item: NotificationItem) => {
    const ms = timeOf(item.at);
    return Number.isNaN(ms) ? 0 : ms;
  };
  return all
    // Faol favqulodda rejim — har doim (vaqtidan qat'i nazar).
    .filter((item) => item.kind === 'EMERGENCY' || at(item) <= nowMs)
    .sort((a, b) => at(b) - at(a) || a.id.localeCompare(b.id))
    .slice(0, FEED_LIMIT);
}

/** Rolga mos "ochiq so'rovlar" (bosh sahifa KPI): erta ketish + to'lov tekshiruvlari. */
export function openRequests(t: Tables, actor: Actor): OpenRequests | null {
  if (!roleHas(actor.role, 'attendance.view')) return null;
  const earlyExits = inScope(actor, 'attendance.view', t.earlyExits.filter((e) => e.status === 'PENDING')).length;
  const verifications = roleHas(actor.role, 'payments.manage') ? t.verifications.filter((v) => v.status === 'OPEN').length : null;
  const href = earlyExits === 0 && (verifications ?? 0) > 0 ? '/reminders/verifications' : '/attendance/early-exit';
  return { earlyExits, verifications, total: earlyExits + (verifications ?? 0), href };
}

/** O'qilganlik (backend `notification-reads.ts` bilan bir xil): kalit `id@at`, `*` — shu paytgacha hammasi. */
export const READ_ALL_KEY = '*';
export const MAX_READ_ITEMS = 100;
export const readKeyOf = (item: NotificationReadRef) => `${item.id}@${new Date(item.at).toISOString()}`;

function withReads(t: Tables, staffId: string, items: NotificationItem[]): NotificationItem[] {
  const reads = (t.notificationReads ?? []).filter((r) => r.staffId === staffId);
  const all = reads.find((r) => r.key === READ_ALL_KEY);
  const keys = new Set(reads.filter((r) => r.key !== READ_ALL_KEY).map((r) => r.key));
  const allAt = all ? Date.parse(all.readAt) : Number.NaN;
  return items.map((item) => ({ ...item, read: keys.has(readKeyOf(item)) || Date.parse(item.at) <= allAt }));
}

export const notificationsService = {
  async feed(): Promise<NotificationItem[]> {
    await latency(60, 160);
    const actor = currentActor();
    assertCan(actor, 'dashboard.view');
    const t = getTables();
    return withReads(t, actor.staffId, buildFeed(t, actor, clockNow()));
  },

  async markRead(input: { items: NotificationReadRef[] }): Promise<{ read: number }> {
    await latency(30, 80);
    const actor = currentActor();
    assertCan(actor, 'dashboard.view');
    const items = input.items ?? [];
    if (items.length === 0 || items.length > MAX_READ_ITEMS || items.some((i) => !i.id || Number.isNaN(Date.parse(i.at)))) {
      throw new ServiceError('VALIDATION', 'items: invalid');
    }
    const keys = [...new Set(items.map(readKeyOf))];
    const readAt = toLocalIso(clockNow());
    return transact((t) => {
      const mine = new Set((t.notificationReads ?? []).filter((r) => r.staffId === actor.staffId).map((r) => r.key));
      t.notificationReads = [...(t.notificationReads ?? []), ...keys.filter((k) => !mine.has(k)).map((key) => ({ staffId: actor.staffId, key, readAt }))];
      return { read: keys.length };
    });
  },

  /** «Hammasini o'qildi»: shu paytgacha bo'lganlar; alohida belgilar keraksiz — o'chiriladi. */
  async markAllRead(): Promise<{ readAt: string }> {
    await latency(30, 80);
    const actor = currentActor();
    assertCan(actor, 'dashboard.view');
    const readAt = toLocalIso(clockNow());
    return transact((t) => {
      t.notificationReads = [...(t.notificationReads ?? []).filter((r) => r.staffId !== actor.staffId), { staffId: actor.staffId, key: READ_ALL_KEY, readAt }];
      return { readAt };
    });
  },
};
