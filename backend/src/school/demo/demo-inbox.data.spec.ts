import { readKeyOf } from '../insights/notification-reads';
import { STAFF_ANNOUNCEMENT_KIND } from '../leader-mobile/leader-announcement-kind';
import { PARENT_TOPICS } from '../parent-connect/parent-connect.schemas';
import { buildDemoInbox } from './demo-inbox.data';
import { buildDemoSchool, DEMO_REVIEWERS } from './demo-school.data';

const TODAY = '2026-12-08';
/** Toshkent yarim tuni (UTC+5). */
const TODAY_START = new Date(`${TODAY}T00:00:00+05:00`);

describe('buildDemoInbox («Namuna maktabi» xabarlari va bildirishnomalari)', () => {
  const plan = buildDemoSchool(TODAY);
  const inbox = buildDemoInbox(plan, TODAY);
  const reviewers = DEMO_REVIEWERS.map((username) => plan.staff.find((s) => s.username === username)!);
  const director = plan.staff.find((s) => s.role === 'DIRECTOR')!;

  it('deterministik', () => {
    expect(buildDemoInbox(plan, TODAY)).toEqual(inbox);
  });

  it.each(DEMO_REVIEWERS)('%s: uchta yozishma — ochiq o\'qilmagan, ochiq javob berilgan, hal qilingan', (username) => {
    const staff = plan.staff.find((s) => s.username === username)!;
    const own = inbox.threads.filter((t) => t.staffId === staff.id);

    expect(own).toHaveLength(3);
    const unread = own.filter((t) => t.status === 'OPEN' && t.staffUnread > 0);
    const answered = own.filter((t) => t.status === 'OPEN' && t.staffUnread === 0 && t.lastAuthor === 'STAFF');
    const resolved = own.filter((t) => t.status === 'RESOLVED' && t.resolvedAt !== null);
    expect([unread.length, answered.length, resolved.length]).toEqual([1, 1, 1]);
    expect(unread[0]!.lastAuthor).toBe('PARENT');
    expect(unread[0]!.staffReadAt).toBeNull();
  });

  it("o'quvchi — tekshiruvchi dars beradigan sinfdan, vasiy shu o'quvchiga bog'langan, juftlik takrorlanmaydi", () => {
    for (const t of inbox.threads) {
      const student = plan.students.find((s) => s.id === t.studentId)!;
      expect(plan.assignments.some((a) => a.staffId === t.staffId && a.classId === student.classId)).toBe(true);
      expect(plan.studentGuardians).toContainEqual({ studentId: t.studentId, guardianId: t.guardianId });
      expect(reviewers.map((r) => r.id)).toContain(t.staffId);
    }
    const pairs = inbox.threads.map((t) => `${t.guardianId}:${t.staffId}:${t.studentId}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('xabarlar: birinchisida mavzu, xodim xabarida staffId, vaqt tartibi, bugundan oldin, ism qo\'yilgan', () => {
    for (const t of inbox.threads) {
      const rows = inbox.messages.filter((m) => m.threadId === t.id);
      expect(rows.length).toBeGreaterThanOrEqual(1);
      expect(rows.length).toBeLessThanOrEqual(4);
      expect(PARENT_TOPICS).toContain(rows[0]!.topic);
      expect(rows[0]!.author).toBe('PARENT');
      expect(rows.slice(1).every((m) => m.topic === null)).toBe(true);
      for (const m of rows) {
        expect(m.staffId).toBe(m.author === 'STAFF' ? t.staffId : null);
        expect(m.body).not.toContain('{child}');
        expect(m.createdAt.getTime()).toBeLessThan(TODAY_START.getTime());
      }
      const times = rows.map((m) => m.createdAt.getTime());
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(t.lastMessageAt).toEqual(rows[rows.length - 1]!.createdAt);
      expect(t.createdAt).toEqual(rows[0]!.createdAt);
      expect(t.lastAuthor).toBe(rows[rows.length - 1]!.author);
    }
    expect(new Set(inbox.messages.map((m) => m.id)).size).toBe(inbox.messages.length);
  });

  it("e'lonlar: direktordan, tekshiruvchilarga yetadi, bittasi o'qilmagan (qo'ng'iroqcha nuqtasi yonadi)", () => {
    expect(inbox.notifications).toHaveLength(3);
    for (const n of inbox.notifications) {
      expect(n.kind).toBe(STAFF_ANNOUNCEMENT_KIND);
      expect(n.params.byStaffId).toBe(director.id);
      expect(n.staffIds).not.toContain(director.id);
      for (const r of reviewers) expect(n.staffIds).toContain(r.id);
      expect(n.at.getTime()).toBeLessThan(TODAY_START.getTime());
    }
    for (const r of reviewers) {
      const read = new Set(inbox.reads.filter((x) => x.staffId === r.id).map((x) => x.key));
      const unread = inbox.notifications.filter((n) => !read.has(readKeyOf({ id: n.id, at: n.at.toISOString() })));
      expect(unread).toHaveLength(1);
      expect(unread[0]!.params.title).toBe('Pedagogik kengash');
    }
  });
});
