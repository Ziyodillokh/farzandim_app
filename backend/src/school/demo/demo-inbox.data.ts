// «Namuna maktabi» xabarlari va bildirishnomalari (TZ P23): do'kon tekshiruvchilari (`app-review` — Rahimova,
// `play-review` — Ergashev) «Xabarlar» va «Bildirishnomalar» da bo'sh ekran ko'rmasin. Har biriga o'z sinflaridan
// uchta ota-ona yozishmasi (ochiq va o'qilmagan, ochiq va javob berilgan, hal qilingan) va direktor e'lonlari (biri
// o'qilmagan). Sof funksiya: vaqtlar `today` dan oldingi kunlarga bog'liq, identifikatorlar `demoId` dan. Ismlar demo
// vasiylar va o'quvchilarniki; matnlar to'qima. Xabar matni ochiq — shifrlash tiklashda (`SchoolCryptoService`).

import { SchoolStaffRole } from '@prisma/client';
import { readKeyOf } from '../insights/notification-reads';
import { STAFF_ANNOUNCEMENT_KIND } from '../leader-mobile/leader-announcement-kind';
import type { ParentTopic } from '../parent-connect/parent-connect.schemas';
import { demoId } from './demo-ids';
import { addDays, DemoSchoolPlan } from './demo-school.data';

type Author = 'PARENT' | 'STAFF';

export interface DemoThread {
  id: string;
  staffId: string;
  studentId: string;
  guardianId: string;
  status: 'OPEN' | 'RESOLVED';
  lastAuthor: Author;
  lastMessageAt: Date;
  parentUnread: number;
  staffUnread: number;
  parentReadAt: Date | null;
  staffReadAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface DemoMessage {
  id: string;
  threadId: string;
  author: Author;
  staffId: string | null;
  topic: ParentTopic | null;
  body: string;
  createdAt: Date;
}

export interface DemoNotification {
  id: string;
  kind: string;
  at: Date;
  roles: SchoolStaffRole[];
  classIds: string[];
  staffIds: string[];
  params: { title: string; body: string; byStaffId: string; urgent: number };
}

export interface DemoRead {
  staffId: string;
  key: string;
  readAt: Date;
}

export interface DemoInbox {
  threads: DemoThread[];
  messages: DemoMessage[];
  notifications: DemoNotification[];
  reads: DemoRead[];
}

// ── Tarkib ───────────────────────────────────────────────────────────

type Reviewer = 'rahimova' | 'ergashev';

interface ThreadScript {
  key: string;
  teacher: Reviewer;
  className: string;
  /** Sinf ro'yxatidagi o'rni (0 dan). */
  seat: number;
  state: 'unread' | 'answered' | 'resolved';
  topic: ParentTopic;
  /** [kun (`today` ga nisbatan), Toshkent vaqti, muallif, matn]; `{child}` — o'quvchi ismi. */
  messages: readonly (readonly [day: number, time: string, author: Author, text: string])[];
}

const THREADS: readonly ThreadScript[] = [
  {
    key: 'rahimova-homework', teacher: 'rahimova', className: '6-B', seat: 0, state: 'unread', topic: 'HOMEWORK',
    messages: [
      [-1, '19:42', 'PARENT', "Assalomu alaykum, ustoz. {child} kasrlarni qo'shishda maxrajlari har xil bo'lsa adashib qolyapti."],
      [-1, '19:44', 'PARENT', "Uyda qanday mashq qilsak bo'ladi? Qo'shimcha misollar bersangiz, birga ishlaymiz."],
    ],
  },
  {
    key: 'rahimova-absence', teacher: 'rahimova', className: '7-A', seat: 3, state: 'answered', topic: 'ABSENCE',
    messages: [
      [-2, '07:05', 'PARENT', "Assalomu alaykum. {child} kecha kechqurun shamollab qoldi, bugun darsga bormaydi. Ertaga ma'lumotnoma olib boradi."],
      [-2, '07:48', 'STAFF', "Va alaykum assalom. Xabar berganingiz uchun rahmat, tezroq sog'ayib ketsin. Bugungi mavzu — chiziqli tenglamalar, 45-mashqni uyda ko'rib chiqsa bo'ladi."],
    ],
  },
  {
    key: 'rahimova-meeting', teacher: 'rahimova', className: '5-A', seat: 1, state: 'resolved', topic: 'MEETING',
    messages: [
      [-6, '16:10', 'PARENT', "Assalomu alaykum, ustoz. Ota-onalar yig'ilishiga kela olmadim. {child}ning matematikadan o'zlashtirishi haqida qachon gaplashsak bo'ladi?"],
      [-6, '16:32', 'STAFF', "Va alaykum assalom. Payshanba kuni soat 13:30 da 207-xonaga keling. {child} darsda faol, faqat uy vazifalariga ko'proq e'tibor kerak."],
      [-6, '16:40', 'PARENT', 'Rahmat, payshanba kuni albatta boraman.'],
    ],
  },
  {
    key: 'ergashev-homework', teacher: 'ergashev', className: '5-A', seat: 4, state: 'unread', topic: 'HOMEWORK',
    messages: [
      [-1, '20:05', 'PARENT', "Assalomu alaykum, ustoz. «My family» matnini yozishda {child} lug'atdan foydalansa bo'ladimi?"],
    ],
  },
  {
    key: 'ergashev-extra', teacher: 'ergashev', className: '9-A', seat: 2, state: 'answered', topic: 'EXTRA_LESSON',
    messages: [
      [-3, '18:20', 'PARENT', "Assalomu alaykum. {child} ingliz tilidan qo'shimcha shug'ullanmoqchi. Maktabda to'garak bormi?"],
      [-3, '18:55', 'STAFF', "Va alaykum assalom. Seshanba va payshanba kunlari 14:30 da 309-xonada to'garak bo'ladi. {child} bemalol kelaversin."],
    ],
  },
  {
    key: 'ergashev-progress', teacher: 'ergashev', className: '6-B', seat: 5, state: 'resolved', topic: 'PROGRESS',
    messages: [
      [-5, '17:15', 'PARENT', "Assalomu alaykum, ustoz. {child} so'nggi paytda ingliz tilida qiynalayotganini aytdi. Qaysi mavzularni takrorlasin?"],
      [-5, '17:40', 'STAFF', 'Va alaykum assalom. Present Simple va Present Continuous farqini takrorlasin, darslikdagi 34–36-betlar yetarli. Darsda men ham yordam beraman.'],
      [-5, '17:46', 'PARENT', 'Katta rahmat, ustoz!'],
    ],
  },
];

/** Direktor e'lonlari (TZ U56) — barcha xodimlarga; `read` — tekshiruvchilar uchun allaqachon o'qilgan. */
const ANNOUNCEMENTS: readonly { key: string; day: number; time: string; read: boolean; title: string; body: string }[] = [
  {
    key: 'council', day: -1, time: '16:20', read: false, title: 'Pedagogik kengash',
    body: "Ertaga soat 14:30 da majlislar zalida pedagogik kengash bo'ladi. Barcha o'qituvchilar qatnashsin.",
  },
  {
    key: 'parents-meeting', day: -3, time: '09:05', read: true, title: "Ota-onalar yig'ilishi",
    body: "Shanba kuni soat 10:00 da sinflarda ota-onalar yig'ilishi o'tkaziladi. Sinf rahbarlari kun tartibini tayyorlab qo'ysin.",
  },
  {
    key: 'method', day: -5, time: '15:10', read: true, title: 'Metodik birlashma',
    body: "Chorshanba kuni 13:30 da 207-xonada metodik birlashma yig'ilishi. Har bir o'qituvchi bitta ochiq dars rejasini olib kelsin.",
  },
];

const MINUTE = 60_000;
const REVIEWERS: readonly Reviewer[] = ['rahimova', 'ergashev'];

/** Toshkent vaqti (UTC+5, yozgi vaqt yo'q) → instant. */
const tashkent = (today: string, day: number, time: string) => new Date(`${addDays(today, day)}T${time}:00+05:00`);
const later = (at: Date, minutes: number) => new Date(at.getTime() + minutes * MINUTE);
const staffId = (key: string) => demoId(`staff:${key}`);

// ── Qurish ───────────────────────────────────────────────────────────

export function buildDemoInbox(plan: DemoSchoolPlan, today: string): DemoInbox {
  const threads: DemoThread[] = [];
  const messages: DemoMessage[] = [];
  for (const script of THREADS) {
    const { thread, rows } = buildThread(plan, today, script);
    threads.push(thread);
    messages.push(...rows);
  }

  const director = staffId('director');
  const recipients = plan.staff.map((s) => s.id).filter((id) => id !== director);
  const notifications = ANNOUNCEMENTS.map(
    (a): DemoNotification => ({
      id: demoId(`announcement:${a.key}`),
      kind: STAFF_ANNOUNCEMENT_KIND,
      at: tashkent(today, a.day, a.time),
      roles: Object.values(SchoolStaffRole),
      classIds: [],
      staffIds: recipients,
      params: { title: a.title, body: a.body, byStaffId: director, urgent: 0 },
    }),
  );
  const reads = ANNOUNCEMENTS.flatMap((a, i) => {
    if (!a.read) return [];
    const n = notifications[i]!;
    const key = readKeyOf({ id: n.id, at: n.at.toISOString() });
    return REVIEWERS.map((r): DemoRead => ({ staffId: staffId(r), key, readAt: later(n.at, 180) }));
  });
  return { threads, messages, notifications, reads };
}

function buildThread(plan: DemoSchoolPlan, today: string, script: ThreadScript): { thread: DemoThread; rows: DemoMessage[] } {
  const classId = plan.classes.find((c) => c.name === script.className)?.id;
  const student = plan.students.filter((s) => s.classId === classId)[script.seat];
  const guardianId = plan.studentGuardians.find((sg) => sg.studentId === student?.id)?.guardianId;
  if (!student || !guardianId) throw new Error(`demo inbox: no student/guardian for ${script.key}`);

  const id = demoId(`thread:${script.key}`);
  const teacherId = staffId(script.teacher);
  const rows = script.messages.map(
    ([day, time, author, text], i): DemoMessage => ({
      id: demoId(`message:${script.key}:${i}`),
      threadId: id,
      author,
      staffId: author === 'STAFF' ? teacherId : null,
      topic: i === 0 ? script.topic : null,
      body: text.replaceAll('{child}', student.firstName),
      createdAt: tashkent(today, day, time),
    }),
  );
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  const lastStaff = [...rows].reverse().find((m) => m.author === 'STAFF');
  const lastStaffIndex = lastStaff ? rows.indexOf(lastStaff) : -1;
  const unread = script.state === 'unread';
  return {
    rows,
    thread: {
      id,
      staffId: teacherId,
      studentId: student.id,
      guardianId,
      status: script.state === 'resolved' ? 'RESOLVED' : 'OPEN',
      lastAuthor: last.author,
      lastMessageAt: last.createdAt,
      parentUnread: 0,
      // O'qilmagan: oxirgi xodim javobidan keyingi ota-ona xabarlari.
      staffUnread: unread ? rows.length - 1 - lastStaffIndex : 0,
      parentReadAt: lastStaff ? later(lastStaff.createdAt, 6) : null,
      staffReadAt: unread ? (lastStaff?.createdAt ?? null) : later(last.createdAt, 5),
      resolvedAt: script.state === 'resolved' ? later(last.createdAt, 20) : null,
      createdAt: first.createdAt,
    },
  };
}
