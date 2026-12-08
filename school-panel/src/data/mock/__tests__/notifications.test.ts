import { beforeEach, describe, expect, it } from 'vitest';

import type { NotificationItem, NotificationKind } from '@/data/contracts';
import { groupByDay, unreadCount } from '@/features/notifications/read-state';
import { type Actor, currentActor } from '../context';
import { getTables, transact } from '../db';
import { notificationsFor, pushNotification } from '../notify';
import { buildFeed, FEED_LIMIT, notificationsService, openRequests } from '../services/notifications';
import { freshDb, loginAs } from './helpers';

const NOW = new Date(2026, 9, 12, 10, 0, 0);

function kindsOf(items: readonly NotificationItem[]): Set<NotificationKind> {
  return new Set(items.map((i) => i.kind));
}

function feedAs(role: Parameters<typeof loginAs>[0]): NotificationItem[] {
  loginAs(role);
  return buildFeed(getTables(), currentActor(), NOW);
}

describe('saqlangan bildirishnomalar: aniq xodimlarga (`staffIds`) belgilanishi', () => {
  beforeEach(freshDb);

  // `homeroomClassIds` — sinf rahbari bo'lgan sinflar (saqlangan signallar sinf rahbari doirasida ko'rinadi).
  const actor = (staffId: string, role: Actor['role'], homeroomClassIds: string[] = []): Actor => ({
    staffId,
    name: staffId,
    role,
    scope: role === 'HOMEROOM' ? 'OWN_CLASS' : 'SCHOOL',
    teachingClassIds: [],
    homeroomClassIds,
  });
  const push = (patch: { roles: Actor['role'][]; staffIds?: string[]; classIds: string[] | null }) =>
    transact((t) =>
      pushNotification(t, { id: 'ntf-test-staff', kind: 'LINK_REVIEW', at: '2026-10-12T05:00:00', params: { studentName: 'A B', className: '7-A' }, subject: null, href: null, ...patch }),
    );
  const visibleTo = (a: Actor) => notificationsFor(getTables(), a).some((n) => n.id === 'ntf-test-staff');

  it('`staffIds` bo\'sh emas: faqat shu xodimlar (rol sharti ham saqlanadi); yozuv yaratilgandan keyin qo\'shilgan xodim lentada ko\'rmaydi', () => {
    push({ roles: ['DIRECTOR', 'ADMIN'], staffIds: ['stf-director'], classIds: ['cls-7a'] });
    expect(visibleTo(actor('stf-director', 'DIRECTOR'))).toBe(true);
    // Xuddi shu rol, lekin ro'yxatda yo'q (keyin tayinlangan direktor) — lentada yo'q (so'rovlar sahifasida ko'radi).
    expect(visibleTo(actor('stf-director-2', 'DIRECTOR'))).toBe(false);
    // Ro'yxatda bor, lekin roli mos emas.
    expect(visibleTo(actor('stf-director', 'PSYCHOLOGIST'))).toBe(false);
  });

  it('`staffIds` yo\'q yoki bo\'sh (hech kim mos kelmasa — direktorlarga zaxira): rol bo\'yicha', () => {
    push({ roles: ['DIRECTOR'], staffIds: [], classIds: ['cls-7a'] });
    expect(visibleTo(actor('stf-director', 'DIRECTOR'))).toBe(true);
    expect(visibleTo(actor('stf-director-2', 'DIRECTOR'))).toBe(true);
    expect(visibleTo(actor('stf-admin', 'ADMIN'))).toBe(false);
  });

  it('sinf doirasi: sinf rahbari faqat o\'z sinfi bildirishnomasini ko\'radi; sinfsiz o\'quvchi (classIds: []) — faqat butun maktab doirasidagilar', () => {
    push({ roles: ['HOMEROOM', 'DIRECTOR'], staffIds: ['hr-a', 'hr-b', 'stf-director'], classIds: ['cls-a'] });
    expect(visibleTo(actor('hr-a', 'HOMEROOM', ['cls-a']))).toBe(true);
    expect(visibleTo(actor('hr-b', 'HOMEROOM', ['cls-b']))).toBe(false);
    expect(visibleTo(actor('stf-director', 'DIRECTOR'))).toBe(true);
    push({ roles: ['HOMEROOM', 'DIRECTOR'], staffIds: ['hr-a', 'stf-director'], classIds: [] });
    expect(visibleTo(actor('hr-a', 'HOMEROOM', ['cls-a']))).toBe(false);
    expect(visibleTo(actor('stf-director', 'DIRECTOR'))).toBe(true);
  });
});

describe('bildirishnomalar lentasi: rolga mos', () => {
  beforeEach(freshDb);

  it('direktor: erta ketish, to\'lov tekshiruvi va xabarlar; Bola ovozi murojaatlari yo\'q', () => {
    const kinds = kindsOf(feedAs('DIRECTOR'));
    expect(kinds.has('EARLY_EXIT_PENDING')).toBe(true);
    expect(kinds.has('VERIFICATION_OPEN')).toBe(true);
    expect(kinds.has('MESSAGE_SENT')).toBe(true);
    expect(kinds.has('CARE_NEW')).toBe(false);
    expect(kinds.has('CARE_URGENT')).toBe(false);
  });

  it('psixolog: faqat murojaatlar (shaxsiy), davomat/to\'lov/xabar yo\'q', () => {
    const items = feedAs('PSYCHOLOGIST');
    const kinds = kindsOf(items);
    expect(kinds.has('CARE_URGENT') || kinds.has('CARE_NEW')).toBe(true);
    for (const k of ['EARLY_EXIT_PENDING', 'VERIFICATION_OPEN', 'MESSAGE_SENT', 'EMERGENCY'] as const) expect(kinds.has(k)).toBe(false);
    // Murojaat elementida ism yo'q — faqat sinf.
    const care = items.find((i) => i.kind.startsWith('CARE_'));
    expect(Object.keys(care?.params ?? {})).toEqual(['className']);
    expect(care?.subject?.uz).toBeTruthy();
  });

  it('sinf rahbari: faqat o\'z sinfining erta ketish so\'rovlari, to\'lov yo\'q', () => {
    const items = feedAs('HOMEROOM');
    const exits = items.filter((i) => i.kind === 'EARLY_EXIT_PENDING');
    expect(exits.length).toBeGreaterThan(0);
    const ids = exits.map((i) => i.id.replace('exit:', ''));
    const classIds = getTables().earlyExits.filter((e) => ids.includes(e.id)).map((e) => e.classId);
    expect(new Set(classIds)).toEqual(new Set(['cls-7a']));
    expect(kindsOf(items).has('VERIFICATION_OPEN')).toBe(false);
  });

  it('navbatchi: erta ketish va xavfsizlik signali, xabarlar yo\'q', () => {
    const kinds = kindsOf(feedAs('DUTY'));
    expect(kinds.has('EARLY_EXIT_PENDING')).toBe(true);
    expect(kinds.has('MESSAGE_SENT')).toBe(false);
    expect(kinds.has('VERIFICATION_OPEN')).toBe(false);
  });

  it('erta ketish: tarix ruxsatisiz (navbatchi) — faqat bugungi va sababsiz; sinf rahbari sababni ko\'radi', () => {
    transact((t) => {
      const today = t.earlyExits.find((e) => e.status === 'PENDING' && e.classId === 'cls-7a');
      if (!today) throw new Error('seed: pending early exit in 7-A');
      t.earlyExits.push({ ...today, id: 'ee-old', date: '2026-10-09', requestedAt: '2026-10-09T09:00:00', reason: 'Shifokor ko\'rigi' });
      t.earlyExits = t.earlyExits.map((e) => (e.id === today.id ? { ...e, date: '2026-10-12', requestedAt: '2026-10-12T08:30:00' } : e));
    });
    const duty = feedAs('DUTY').filter((i) => i.kind === 'EARLY_EXIT_PENDING');
    expect(duty.length).toBeGreaterThan(0);
    expect(duty.map((i) => i.id)).not.toContain('exit:ee-old');
    for (const item of duty) expect(item.subject).toBeNull();
    const homeroom = feedAs('HOMEROOM').filter((i) => i.kind === 'EARLY_EXIT_PENDING');
    expect(homeroom.find((i) => i.id === 'exit:ee-old')?.subject?.uz).toBe('Shifokor ko\'rigi');
  });

  it('id\'lar barqaror va manbaga ko\'ra prefiksli', () => {
    const items = feedAs('DIRECTOR');
    for (const item of items) {
      const prefix = { EARLY_EXIT_PENDING: 'exit:', VERIFICATION_OPEN: 'ver:', MESSAGE_SENT: 'ann:', EMERGENCY: 'emg:' }[item.kind as string];
      if (prefix) expect(item.id.startsWith(prefix)).toBe(true);
    }
    expect(buildFeed(getTables(), currentActor(), NOW).map((i) => i.id)).toEqual(items.map((i) => i.id));
  });

  it('xavfsizlik signali: params {} va subject null (saqlangan yozuvda bo\'lsa ham)', () => {
    transact((t) => {
      pushNotification(t, {
        id: 'ntf-leak',
        kind: 'SAFETY_SIGNAL',
        at: '2026-10-12T09:30:00',
        roles: ['DIRECTOR'],
        classIds: null,
        params: { name: 'Aliyev Vali', className: '7-A' },
        subject: { uz: 'Matn', ru: 'Текст' },
        href: null,
      });
    });
    const signals = feedAs('DIRECTOR').filter((i) => i.kind === 'SAFETY_SIGNAL');
    expect(signals.length).toBeGreaterThan(0);
    for (const s of signals) {
      expect(s.params).toEqual({});
      expect(s.subject).toBeNull();
      expect(s.tone).toBe('destructive');
    }
  });

  it('eng yangilari birinchi, ko\'pi bilan 30 ta; demo soatidan keyingilar ko\'rinmaydi', () => {
    transact((t) => {
      for (let i = 0; i < 40; i++) {
        const minute = String(i % 60).padStart(2, '0');
        pushNotification(t, { id: `ntf-test-${i}`, kind: 'TEST_COMPLETED', at: `2026-10-12T08:${minute}:00`, roles: ['PSYCHOLOGIST'], classIds: null, params: { count: 2 }, subject: { uz: 'Test', ru: 'Тест' }, href: null });
      }
      pushNotification(t, { id: 'ntf-future', kind: 'TEST_COMPLETED', at: '2026-10-12T15:00:00', roles: ['PSYCHOLOGIST'], classIds: null, params: {}, subject: null, href: null });
    });
    const items = feedAs('PSYCHOLOGIST');
    expect(items).toHaveLength(FEED_LIMIT);
    const times = items.map((i) => Date.parse(i.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(items.some((i) => i.id === 'ntf-future')).toBe(false);
  });

  it('TEST_COMPLETED: count bo\'lmasa — 1', () => {
    transact((t) => {
      pushNotification(t, { id: 'ntf-nocount', kind: 'TEST_COMPLETED', at: '2026-10-12T09:59:00', roles: ['PSYCHOLOGIST'], classIds: null, params: {}, subject: null, href: null });
    });
    expect(feedAs('PSYCHOLOGIST').find((i) => i.id === 'ntf-nocount')?.params.count).toBe(1);
  });

  it('favqulodda rejim: maktab rejimini ko\'radiganlarga', () => {
    transact((t) => {
      t.emergency = { active: true, scope: 'SCHOOL', classIds: [], reason: 'Mashq', byStaffId: 'stf-director', at: '2026-10-12T09:45:00' };
    });
    expect(kindsOf(feedAs('DIRECTOR')).has('EMERGENCY')).toBe(true);
    expect(kindsOf(feedAs('HOMEROOM')).has('EMERGENCY')).toBe(true);
    expect(kindsOf(feedAs('PSYCHOLOGIST')).has('EMERGENCY')).toBe(false);
  });

  it('demo soatidan keyingi ochiq so\'rovlar vaqti kelguncha yashirin (favqulodda — har doim)', () => {
    transact((t) => {
      t.verifications = t.verifications.map((v, i) => (i === 0 ? { ...v, status: 'OPEN' as const, createdAt: '2026-10-12T11:30:00' } : v));
      t.emergency = { active: true, scope: 'SCHOOL', classIds: [], reason: '', byStaffId: 'stf-director', at: '2026-10-12T14:00:00' };
    });
    const firstId = `ver:${getTables().verifications[0]?.id}`;
    const items = feedAs('DIRECTOR');
    expect(items.some((i) => i.id === firstId)).toBe(false);
    expect(kindsOf(items).has('EMERGENCY')).toBe(true);
    loginAs('DIRECTOR');
    expect(buildFeed(getTables(), currentActor(), new Date(2026, 9, 12, 11, 31)).some((i) => i.id === firstId)).toBe(true);
  });

  it('servis: sessiya talab qilinadi va lenta qaytadi', async () => {
    loginAs('ADMIN');
    const items = await notificationsService.feed();
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(FEED_LIMIT);
  });
});

describe('ochiq so\'rovlar (bosh sahifa KPI)', () => {
  beforeEach(freshDb);

  it('direktor: erta ketish + to\'lov tekshiruvlari', () => {
    loginAs('DIRECTOR');
    const t = getTables();
    const r = openRequests(t, currentActor());
    const pending = t.earlyExits.filter((e) => e.status === 'PENDING').length;
    const open = t.verifications.filter((v) => v.status === 'OPEN').length;
    expect(r).toEqual({ earlyExits: pending, verifications: open, total: pending + open, href: '/attendance/early-exit' });
  });

  it('sinf rahbari: faqat o\'z sinfi, to\'lov — null', () => {
    loginAs('HOMEROOM');
    const r = openRequests(getTables(), currentActor());
    expect(r?.verifications).toBeNull();
    expect(r?.earlyExits).toBe(getTables().earlyExits.filter((e) => e.status === 'PENDING' && e.classId === 'cls-7a').length);
  });

  it('psixolog (davomat ruxsati yo\'q) — null', () => {
    loginAs('PSYCHOLOGIST');
    expect(openRequests(getTables(), currentActor())).toBeNull();
  });

  it('erta ketish bo\'lmasa — tekshiruvlar sahifasiga', () => {
    loginAs('ADMIN');
    transact((t) => {
      t.earlyExits = t.earlyExits.map((e) => ({ ...e, status: 'APPROVED' as const }));
    });
    const r = openRequests(getTables(), currentActor());
    expect(r?.earlyExits).toBe(0);
    expect(r?.href).toBe('/reminders/verifications');
  });
});

describe('o\'qildi holati (serverda, TZ U44)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
    transact((t) => {
      t.notifications = [];
      pushNotification(t, { id: 'ntf-a', kind: 'STAFF_DELETION_REQUEST', at: '2026-10-12T08:00:00', roles: ['DIRECTOR'], classIds: null, params: { name: 'X' }, subject: null, href: null });
      pushNotification(t, { id: 'ntf-b', kind: 'STAFF_DELETION_REQUEST', at: '2026-10-12T09:00:00', roles: ['DIRECTOR', 'ADMIN'], classIds: null, params: { name: 'Y' }, subject: null, href: null });
    });
  });

  const readOf = async () => Object.fromEntries((await notificationsService.feed()).filter((i) => i.id.startsWith('ntf-')).map((i) => [i.id, i.read]));

  it("lentada har biri o'qilmagan; bittasini o'qish — faqat u; joyida yangilangani yana o'qilmagan", async () => {
    expect(await readOf()).toEqual({ 'ntf-a': false, 'ntf-b': false });
    const a = (await notificationsService.feed()).find((i) => i.id === 'ntf-a')!;
    expect(await notificationsService.markRead({ items: [{ id: a.id, at: a.at }] })).toEqual({ read: 1 });
    expect(await readOf()).toEqual({ 'ntf-a': true, 'ntf-b': false });

    transact((t) => {
      t.notifications = t.notifications.map((n) => (n.id === 'ntf-a' ? { ...n, at: '2026-10-12T09:30:00' } : n));
    });
    expect((await readOf())['ntf-a']).toBe(false);
  });

  it("hammasini o'qildi — shu paytgacha bo'lganlar; har xodimniki alohida; noto'g'ri kirish — VALIDATION", async () => {
    await notificationsService.markAllRead();
    expect(await readOf()).toEqual({ 'ntf-a': true, 'ntf-b': true });
    expect(getTables().notificationReads?.filter((r) => r.staffId === currentActor().staffId).map((r) => r.key)).toEqual(['*']);

    loginAs('ADMIN');
    expect((await readOf())['ntf-b']).toBe(false);
    await expect(notificationsService.markRead({ items: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(notificationsService.markRead({ items: [{ id: 'x', at: 'soon' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it("o'qilmaganlar soni va Bugun / Oldinroq guruhlari", () => {
    const items = [
      { at: '2026-10-12T09:00:00', read: false },
      { at: '2026-10-11T12:00:00', read: true },
      { at: '2026-10-12T11:00:00' },
    ];
    expect(unreadCount(items)).toBe(2);
    const groups = groupByDay(items, '2026-10-12');
    expect(groups.today).toHaveLength(2);
    expect(groups.earlier).toHaveLength(1);
  });
});

describe("rahbar e'loni xodimlarga (STAFF_ANNOUNCEMENT, TZ U56) — backend bilan bir xil", () => {
  beforeEach(freshDb);

  it("demo: oluvchilar (sinf rahbari, psixolog ham) ko'radi, yuboruvchi direktor — yo'q; sarlavha, matn, kim", () => {
    for (const role of ['ADMIN', 'HOMEROOM', 'PSYCHOLOGIST'] as const) {
      const found = feedAs(role).find((i) => i.kind === 'STAFF_ANNOUNCEMENT');
      expect(found).toMatchObject({ tone: 'info', params: { title: expect.any(String), body: expect.any(String), byName: expect.any(String), urgent: 0 } });
    }
    expect(kindsOf(feedAs('DIRECTOR')).has('STAFF_ANNOUNCEMENT')).toBe(false);
  });

  it('shoshilinch — ogohlantiruvchi rang', () => {
    transact((t) =>
      pushNotification(t, {
        id: 'ntf-ann-urgent',
        kind: 'STAFF_ANNOUNCEMENT',
        at: '2026-10-12T05:00:00',
        roles: ['ADMIN'],
        staffIds: ['stf-admin'],
        classIds: null,
        params: { title: 'Evakuatsiya', body: 'Hozir', byName: 'Direktor', urgent: 1 },
        subject: null,
        href: null,
      }),
    );
    expect(feedAs('ADMIN').find((i) => i.id === 'ntf-ann-urgent')).toMatchObject({ tone: 'warning' });
  });
});
