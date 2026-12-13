// «Namuna maktabi» (TZ P23) — sintetik demo maktab tarkibi. Sof funksiya: bir kunda har safar bir xil natija
// (barqaror UUID'lar `demoId` dan); faqat sanalar (o'quv yili, uy ishi muddatlari) `today` ga bog'liq. Haqiqiy shaxs yo'q:
// ismlar to'qima, telefonlar «+998 00 …» (bunday operator kodi yo'q — ota-ona ilovasidagi hisobga bog'lanib qolmaydi).
// Tarkib TZ demo namunasiga mos: 6-B, sinf rahbari Malika Tosheva, matematika — Nigora Rahimova, o'quvchi Aziza
// Karimova, 1-dars 08:30.

import {
  GuardianRelation,
  SchoolCardKind,
  SchoolCardStatus,
  SchoolGender,
  SchoolHomeworkStatus,
  SchoolStaffRole,
  SchoolSubjectKey,
} from '@prisma/client';
import { verhoeffDigit } from '../attendance/card-number';
import { demoId } from './demo-ids';

export const DEMO_SCHOOL_CODE = 'namuna';
/** Do'kon tekshiruvchilari loginlari (sir emas; parol faqat muhit o'zgaruvchisidan). */
export const DEMO_REVIEWERS = ['app-review', 'play-review'] as const;

export interface DemoStaff {
  id: string;
  fullName: string;
  position: string;
  role: SchoolStaffRole;
  phone: string;
  username: string | null;
  storeReviewer: boolean;
}

export interface DemoClass {
  id: string;
  grade: number;
  letter: string;
  name: string;
  room: string;
  homeroomStaffId: string;
}

export interface DemoAssignment {
  id: string;
  staffId: string;
  classId: string;
  subject: SchoolSubjectKey;
  startsOn: string;
  endsOn: null;
}

export interface DemoLesson {
  id: string;
  classId: string;
  weekday: number;
  periodNo: number;
  subject: string;
  subjectKey: SchoolSubjectKey;
  room: string;
  teacherName: string;
  teacherStaffId: string;
}

export interface DemoStudent {
  id: string;
  classId: string;
  lastName: string;
  firstName: string;
  gender: SchoolGender;
  birthDate: string;
  studentCode: string;
  enrolledAt: string;
}

export interface DemoGuardian {
  id: string;
  fullName: string;
  phone: string;
  relation: GuardianRelation;
}

export interface DemoHomework {
  id: string;
  classIds: string[];
  materialKind: 'WRITTEN';
  materialId: 'written';
  title: string;
  note: string;
  estimatedMinutes: number;
  dueDate: string;
  byStaffId: string;
  subjectKey: SchoolSubjectKey;
}

export interface DemoSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  status: SchoolHomeworkStatus;
  submittedAt: Date;
  reviewedAt: Date | null;
  reviewedByStaffId: string | null;
}

export interface DemoCard {
  id: string;
  studentId: string;
  uid: string;
  kind: SchoolCardKind;
  number: string;
  status: SchoolCardStatus;
  issuedAt: Date;
  blockedAt: Date | null;
  blockedReason: string | null;
}

export interface DemoSchoolPlan {
  school: { id: string; code: string; name: string; shortName: string; city: string; address: string; academicYear: string };
  shift: { id: string; name: string; start: string; end: string; weekdays: number[]; periods: { no: number; start: string; end: string; kind: 'LESSON' | 'BREAK' }[] };
  staff: DemoStaff[];
  classes: DemoClass[];
  assignments: DemoAssignment[];
  lessons: DemoLesson[];
  students: DemoStudent[];
  cards: DemoCard[];
  guardians: DemoGuardian[];
  studentGuardians: { studentId: string; guardianId: string }[];
  homework: DemoHomework[];
  submissions: DemoSubmission[];
}

// ── Tarkib ───────────────────────────────────────────────────────────

const STAFF: readonly (Omit<DemoStaff, 'id' | 'phone' | 'username' | 'storeReviewer'> & { key: string; username?: (typeof DEMO_REVIEWERS)[number] })[] = [
  { key: 'director', fullName: 'Akmal Yusupov', position: 'Direktor', role: 'DIRECTOR' },
  { key: 'deputy', fullName: 'Dilnoza Karimova', position: 'Administrator', role: 'ADMIN' },
  { key: 'psych', fullName: 'Sevara Aliyeva', position: 'Psixolog', role: 'PSYCHOLOGIST' },
  { key: 'tosheva', fullName: 'Malika Tosheva', position: "Ona tili va adabiyot o'qituvchisi", role: 'HOMEROOM' },
  { key: 'rahimova', fullName: 'Nigora Rahimova', position: "Matematika o'qituvchisi", role: 'HOMEROOM', username: 'app-review' },
  { key: 'ergashev', fullName: 'Jasur Ergashev', position: "Ingliz tili o'qituvchisi", role: 'HOMEROOM', username: 'play-review' },
  { key: 'nazarov', fullName: 'Bekzod Nazarov', position: "Fizika o'qituvchisi", role: 'TEACHER' },
  { key: 'saidova', fullName: 'Gulnora Saidova', position: "Tarix o'qituvchisi", role: 'TEACHER' },
  { key: 'xolmatova', fullName: 'Zarina Xolmatova', position: "Biologiya o'qituvchisi", role: 'HOMEROOM' },
  { key: 'rasulov', fullName: 'Otabek Rasulov', position: "Jismoniy tarbiya o'qituvchisi", role: 'TEACHER' },
  // Oxirida: telefon raqami tartib bo'yicha (`fakePhone`) — oldingi xodimlarniki o'zgarmaydi.
  { key: 'zavuch', fullName: "Shahnoza Yo'ldosheva", position: "O'quv ishlari bo'yicha direktor o'rinbosari", role: 'ACADEMIC_DEPUTY' },
];

type Subject = readonly [key: SchoolSubjectKey, label: string, teacher: string];
const CORE: readonly Subject[] = [
  ['MATH', 'Matematika', 'rahimova'],
  ['ENGLISH', 'Ingliz tili', 'ergashev'],
  ['NATIVE', 'Ona tili', 'tosheva'],
  ['HISTORY', 'Tarix', 'saidova'],
  ['BIOLOGY', 'Biologiya', 'xolmatova'],
];
const JUNIOR: readonly Subject[] = [...CORE, ['PHYSICAL_EDUCATION', 'Jismoniy tarbiya', 'rasulov']];
const SENIOR: readonly Subject[] = [...CORE, ['PHYSICS', 'Fizika', 'nazarov']];

const CLASSES = [
  { grade: 5, letter: 'A', room: '105', homeroom: 'xolmatova', subjects: JUNIOR },
  { grade: 6, letter: 'B', room: '206', homeroom: 'tosheva', subjects: JUNIOR },
  { grade: 7, letter: 'A', room: '207', homeroom: 'rahimova', subjects: SENIOR },
  { grade: 9, letter: 'A', room: '309', homeroom: 'ergashev', subjects: SENIOR },
] as const;

const DAYS = 6;
const PERIODS = 6;
const STUDENTS_PER_CLASS = 12;

const PERIOD_TIMES: readonly (readonly [string, string])[] = [
  ['08:30', '09:15'], ['09:25', '10:10'], ['10:20', '11:05'], ['11:25', '12:10'], ['12:20', '13:05'], ['13:10', '13:55'],
];

const GIRLS = ['Madina', 'Mohinur', 'Nilufar', 'Aziza', 'Sevinch', 'Shahzoda', 'Zarina', 'Dilnoza', 'Gulnoza', 'Malika', 'Sabina', 'Rayhona'];
const BOYS = ['Aziz', 'Bobur', 'Doniyor', 'Jamshid', 'Sardor', 'Temur', "Ulug'bek", 'Shohruh', 'Javohir', 'Islom', 'Firdavs', 'Akbar'];
const MOTHERS = ['Feruza', 'Nodira', 'Gulchehra', 'Mavluda', 'Dilfuza', 'Shoira', 'Muhabbat', 'Zulfiya', 'Barno', 'Lola', 'Kamola', 'Iroda'];
const FATHERS = ['Rustam', 'Alisher', 'Sherzod', 'Farhod', 'Botir', 'Anvar', 'Davron', 'Ilhom', 'Nodir', 'Shavkat', 'Ravshan', 'Zafar'];
const SURNAMES = ['Tursunov', 'Yusupov', 'Nazarov', 'Saidov', 'Aliyev', 'Karimov', 'Rahimov', 'Ergashev', 'Xolmatov', 'Rasulov', 'Abdullayev', 'Mirzayev'];

const female = (surname: string) => `${surname}a`;

/** Haqiqiy raqam bo'la olmaydigan telefon: «+998 00 ddd dd dd». */
function fakePhone(n: number): string {
  const s = String(n).padStart(7, '0');
  return `+998 00 ${s.slice(0, 3)} ${s.slice(3, 5)} ${s.slice(5, 7)}`;
}

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Uy ishi identifikatori (`HOMEWORK` kaliti bo'yicha) — daftar rasmlari shu orqali ishga bog'lanadi. */
export const demoHomeworkId = (key: string) => demoId(`homework:${key}`);

/** O'quv yili avgustdan almashadi (`defaultAcademicYear` bilan bir xil qoida). */
function schoolYearStart(today: string): number {
  const [year, month] = today.split('-').map(Number);
  return month >= 8 ? year : year - 1;
}

/** Kartasi hali berilmagan o'quvchilar (5-A va 7-A) — «karta yo'q» holati ham ko'rinsin. */
const NO_CARD = new Set([7, 30]);
/** Yo'qolib bloklangan karta (9-A) — bloklash/qayta berish oqimi ko'rinsin. */
const BLOCKED_CARD = 41;

/**
 * Deterministik demo karta: raqam «9» + o'quvchi tartibi (8 xona) + Verhoeff — haqiqiy kartalar bilan deyarli
 * to'qnashmaydi (yangi raqamlar `freshCardNumbers` da band raqamlarni chetlab o'tadi); UID demo UUID'dan olinadi.
 */
function demoCard(n: number, studentId: string, startYear: number, today: string): DemoCard | null {
  if (NO_CARD.has(n)) return null;
  const id = demoId(`card:${n}`);
  const base = `9${String(n).padStart(8, '0')}`;
  const blocked = n === BLOCKED_CARD;
  return {
    id,
    studentId,
    uid: id.replace(/-/g, '').slice(0, 14).toUpperCase(),
    kind: 'UID',
    number: `${base}${verhoeffDigit(base)}`,
    status: blocked ? 'BLOCKED' : 'ACTIVE',
    issuedAt: new Date(`${startYear}-08-01T00:00:00.000Z`),
    blockedAt: blocked ? new Date(`${today}T03:00:00.000Z`) : null,
    blockedReason: blocked ? "Yo'qolgan" : null,
  };
}

// ── Qurish ───────────────────────────────────────────────────────────

/** `today` — Toshkent kuni (YYYY-MM-DD). */
export function buildDemoSchool(today: string): DemoSchoolPlan {
  const startYear = schoolYearStart(today);
  const staffId = (key: string) => demoId(`staff:${key}`);
  const staffByKey = new Map(STAFF.map((s) => [s.key, s]));

  const staff: DemoStaff[] = STAFF.map((s, i) => ({
    id: staffId(s.key),
    fullName: s.fullName,
    position: s.position,
    role: s.role,
    phone: fakePhone(9_000_000 + i + 1),
    username: s.username ?? null,
    storeReviewer: s.username !== undefined,
  }));

  const classes: DemoClass[] = CLASSES.map((c) => ({
    id: demoId(`class:${c.grade}-${c.letter}`),
    grade: c.grade,
    letter: c.letter,
    name: `${c.grade}-${c.letter}`,
    room: c.room,
    homeroomStaffId: staffId(c.homeroom),
  }));

  const assignments: DemoAssignment[] = CLASSES.flatMap((c, ci) =>
    c.subjects.map(([subject, , teacher]) => ({
      id: demoId(`assignment:${classes[ci]!.name}:${subject}`),
      staffId: staffId(teacher),
      classId: classes[ci]!.id,
      subject,
      startsOn: `${startYear}-08-01`,
      endsOn: null,
    })),
  );

  // Lotin kvadrati: har fan haftasiga 6 marta, kunda bir marta.
  const lessons: DemoLesson[] = CLASSES.flatMap((c, ci) =>
    Array.from({ length: DAYS * PERIODS }, (_, n) => {
      const weekday = Math.floor(n / PERIODS) + 1;
      const periodNo = (n % PERIODS) + 1;
      const [subjectKey, subject, teacher] = c.subjects[(weekday + periodNo + ci) % c.subjects.length]!;
      return {
        id: demoId(`lesson:${classes[ci]!.name}:${weekday}:${periodNo}`),
        classId: classes[ci]!.id,
        weekday,
        periodNo,
        subject,
        subjectKey,
        room: c.room,
        teacherName: staffByKey.get(teacher)!.fullName,
        teacherStaffId: staffId(teacher),
      };
    }),
  );

  const students: DemoStudent[] = [];
  const cards: DemoCard[] = [];
  const guardians: DemoGuardian[] = [];
  const studentGuardians: { studentId: string; guardianId: string }[] = [];
  CLASSES.forEach((c, ci) => {
    for (let i = 0; i < STUDENTS_PER_CLASS; i++) {
      const n = ci * STUDENTS_PER_CLASS + i;
      const isGirl = i % 2 === 0;
      const surname = SURNAMES[(i + ci * 5) % SURNAMES.length]!;
      const names = isGirl ? GIRLS : BOYS;
      const student: DemoStudent = {
        id: demoId(`student:${n}`),
        classId: classes[ci]!.id,
        lastName: isGirl ? female(surname) : surname,
        firstName: names[(Math.floor(i / 2) + ci * 3) % names.length]!,
        gender: isGirl ? 'FEMALE' : 'MALE',
        birthDate: `${startYear - c.grade - 6}-${String(((i * 5) % 12) + 1).padStart(2, '0')}-${String(((i * 7) % 28) + 1).padStart(2, '0')}`,
        studentCode: `P-${1001 + n}`,
        enrolledAt: `${startYear - c.grade + 1}-09-02`,
      };
      students.push(student);
      const card = demoCard(n, student.id, startYear, today);
      if (card) cards.push(card);
      const mother: DemoGuardian = {
        id: demoId(`guardian:${n}:mother`),
        fullName: `${female(surname)} ${MOTHERS[n % MOTHERS.length]}`,
        phone: fakePhone(1_000_000 + n * 2),
        relation: 'MOTHER',
      };
      guardians.push(mother);
      studentGuardians.push({ studentId: student.id, guardianId: mother.id });
      if (i % 3 === 0) {
        const father: DemoGuardian = {
          id: demoId(`guardian:${n}:father`),
          fullName: `${surname} ${FATHERS[n % FATHERS.length]}`,
          phone: fakePhone(1_000_000 + n * 2 + 1),
          relation: 'FATHER',
        };
        guardians.push(father);
        studentGuardians.push({ studentId: student.id, guardianId: father.id });
      }
    }
  });

  const classId = (name: string) => classes.find((c) => c.name === name)!.id;
  const homework = HOMEWORK.map((h) => ({
    id: demoHomeworkId(h.key),
    classIds: [classId(h.className)],
    materialKind: 'WRITTEN' as const,
    materialId: 'written' as const,
    title: h.title,
    note: h.note,
    estimatedMinutes: h.minutes,
    dueDate: addDays(today, h.dueInDays),
    byStaffId: staffId(h.teacher),
    subjectKey: h.subject,
  }));

  const submissions = homework
    .filter((h) => h.dueDate < today)
    .flatMap((h) => {
      const roster = students.filter((s) => s.classId === h.classIds[0]).slice(0, 7);
      const submittedAt = new Date(`${addDays(h.dueDate, -1)}T14:00:00.000Z`);
      return roster.map((s, i): DemoSubmission => {
        const accepted = i < 2;
        return {
          id: demoId(`submission:${h.id}:${s.id}`),
          assignmentId: h.id,
          studentId: s.id,
          status: accepted ? 'ACCEPTED' : 'SUBMITTED',
          submittedAt,
          reviewedAt: accepted ? new Date(`${h.dueDate}T06:00:00.000Z`) : null,
          reviewedByStaffId: accepted ? h.byStaffId : null,
        };
      });
    });

  return {
    school: {
      id: demoId('school'),
      code: DEMO_SCHOOL_CODE,
      name: 'Namuna maktabi',
      shortName: 'Namuna',
      city: 'Toshkent',
      address: "Namuna ko'chasi, 1 (demo)",
      academicYear: `${startYear}–${startYear + 1}`,
    },
    shift: {
      id: demoId('shift:1'),
      name: '1-smena',
      start: PERIOD_TIMES[0]![0],
      end: PERIOD_TIMES[PERIODS - 1]![1],
      weekdays: [1, 2, 3, 4, 5, 6],
      periods: PERIOD_TIMES.flatMap(([start, end], i) => {
        const lesson = { no: i + 1, start, end, kind: 'LESSON' as const };
        const next = PERIOD_TIMES[i + 1];
        return next ? [lesson, { no: i + 1, start: end, end: next[0], kind: 'BREAK' as const }] : [lesson];
      }),
    },
    staff,
    classes,
    assignments,
    lessons,
    students,
    cards,
    guardians,
    studentGuardians,
    homework,
    submissions,
  };
}

const HOMEWORK: readonly { key: string; className: string; teacher: string; subject: SchoolSubjectKey; title: string; note: string; minutes: number; dueInDays: number }[] = [
  { key: 'math-6b', className: '6-B', teacher: 'rahimova', subject: 'MATH', title: "Kasrlarni qo'shish: 1–12-misollar", note: 'Daftarga yechib, rasmini yuboring.', minutes: 30, dueInDays: -1 },
  { key: 'math-7a', className: '7-A', teacher: 'rahimova', subject: 'MATH', title: 'Chiziqli tenglamalar: 45-mashq', note: 'Har bir tenglamani tekshirib qo\'ying.', minutes: 35, dueInDays: 1 },
  { key: 'math-5a', className: '5-A', teacher: 'rahimova', subject: 'MATH', title: 'Natural sonlarni taqqoslash: 3-bet', note: '', minutes: 20, dueInDays: 3 },
  { key: 'eng-9a', className: '9-A', teacher: 'ergashev', subject: 'ENGLISH', title: 'Present Perfect: 10 ta gap tuzing', note: "Har bir gapda «already» yoki «yet» bo'lsin.", minutes: 25, dueInDays: -1 },
  { key: 'eng-5a', className: '5-A', teacher: 'ergashev', subject: 'ENGLISH', title: 'My family — 8 gapli matn', note: '', minutes: 25, dueInDays: 1 },
  { key: 'eng-6b', className: '6-B', teacher: 'ergashev', subject: 'ENGLISH', title: "Yangi so'zlar: 5-dars, 15 ta so'z", note: "So'zlarni gap ichida ishlating.", minutes: 20, dueInDays: 2 },
];
