import type {
  Announcement,
  CardKind,
  NotifyPolicy,
  CardStatus,
  StaffDayStatus,
  StaffExcuse,
  CardTapResult,
  AttendanceEvent,
  AttendanceRecord,
  AuditLog,
  CareQuestion,
  CareRequest,
  CareSettings,
  CareResponse,
  CareSurvey,
  ClassActivity,
  DeviceState,
  EarlyExitRequest,
  EmergencyState,
  GateDeviceView,
  Guardian,
  Holiday,
  LearningAssignment,
  LearningMaterial,
  ParentNotification,
  PaymentReminder,
  Reminder,
  School,
  SchoolClass,
  SchoolModeException,
  SchoolModePolicy,
  Shift,
  Staff,
  StaffNotification,
  Student,
  StudentNote,
  SubjectKey,
  SubmissionRecord,
  TemplateId,
  TimetableRecord,
  TemplateState,
  PsychAssignment,
  PsychHistoryConfig,
  PsychResult,
  PsychTest,
  VerificationRequest,
} from '@/data/contracts';
import type { AccessTables } from './access-tables';
import type { MockParentThread } from './seed/parent-threads';

/** NFC karta (mock): kontrakt ko'rinishi o'quvchi nomlarisiz (ro'yxatda qo'shiladi). */
export type MockCard = {
  id: string;
  number: string;
  uid: string;
  kind: CardKind;
  status: CardStatus;
  studentId: string;
  issuedAt: string;
  lastTapAt: string | null;
  blockedAt: string | null;
  blockedReason: string | null;
};

/** Karta partiyasi (mock): raqam ajratilgan, chip hali bog'lanmagan o'quvchi. */
export type MockCardReservation = { id: string; number: string; studentId: string; createdAt: string };

export type MockCardTap = {
  id: string;
  tappedAt: string;
  cardId: string | null;
  studentId: string | null;
  uid: string | null;
  result: CardTapResult;
  suspicious: boolean;
  kioskId: string;
  /** Xodim kartasi tegizilgan bo'lsa — karta egasi. */
  holderStaffId?: string | null;
};

/** Xodim NFC kartasi (mock). */
export type MockStaffCard = {
  id: string;
  number: string;
  uid: string;
  kind: CardKind;
  status: CardStatus;
  staffId: string;
  issuedAt: string;
  lastTapAt: string | null;
  blockedAt: string | null;
  blockedReason: string | null;
};

/** Xodim kartasi partiyasi (mock): raqam ajratilgan, chip hali bog'lanmagan xodim. */
export type MockStaffCardReservation = { id: string; number: string; staffId: string; createdAt: string };

/**
 * «Parvoz Gate» qurilmasi (mock, backend `school_gate_devices`): holat va kod muddati o'qishda hisoblanadi. `simulated` —
 * demo qurilmasi: aloqa (har 60 s) va oxirgi tegishlar demo soatiga nisbatan «jonli» ko'rsatiladi.
 */
export type MockGateDevice = Omit<GateDeviceView, 'state'> & { simulated?: boolean };

/** Xodimning ish kuni (mock, backend `school_staff_days`). */
export type MockStaffDay = {
  id: string;
  staffId: string;
  date: string;
  status: StaffDayStatus;
  inAt: string | null;
  outAt: string | null;
  lastInAt: string | null;
  lateMinutes: number;
  source: 'CARD' | 'MANUAL';
  excuse: StaffExcuse | null;
  note: string | null;
  updatedById: string | null;
};

/**
 * Dars yuklamasi (mock, backend `school_teaching_assignments`): xodim × sinf × fan [× guruh] × muddat — fan o'qituvchisi
 * vakolatining YAGONA manbai. Faol: `startsOn <= bugun` va (`endsOn` yo'q yoki `>= bugun`).
 */
export type MockTeachingAssignment = {
  id: string;
  staffId: string;
  classId: string;
  subject: SubjectKey | null;
  /** Maktab fani (`subject = OTHER`). Eski saqlangan bazada yo'q — `null` deb o'qiladi. */
  customSubjectId?: string | null;
  groupName: string | null;
  startsOn: string;
  endsOn: string | null;
  createdAt: string;
  createdById: string | null;
};

/** Maktabning o'z fani (mock, backend `school_custom_subjects`). `nameKey` — takrorni aniqlash uchun normallashtirilgan nom. */
export type MockCustomSubject = { id: string; name: string; nameKey: string; createdAt: string; createdById: string | null };

/**
 * Dars o'rinbosari (mock, backend `school_substitutions`, TZ U37): sinf × sana × dars raqami — bitta o'rinbosar. O'tgan kunlarniki
 * saqlanadi (yo'qlamani kim olganini tushuntiradi).
 */
export type MockSubstitution = {
  id: string;
  classId: string;
  date: string;
  periodNo: number;
  staffId: string;
  createdAt: string;
};

/**
 * Mock bazadagi barcha jadvallar. Yangi jadval qo'shilsa — `db.ts` dagi yumshoq
 * migratsiya (MIGRATIONS) orqali (SCHEMA_VERSION oshirilsa foydalanuvchi ma'lumoti o'chadi).
 */
export type Tables = {
  school: School;
  shifts: Shift[];
  classes: SchoolClass[];
  holidays: Holiday[];
  staff: Staff[];
  students: Student[];
  guardians: Guardian[];
  /** Bugungi yozuvlar va o'tgan kunlardagi TUZATILGAN yozuvlar (qolgani hisoblanadi). */
  attendance: AttendanceRecord[];
  attendanceEvents: AttendanceEvent[];
  earlyExits: EarlyExitRequest[];
  parentNotifications: ParentNotification[];
  policies: SchoolModePolicy[];
  exceptions: SchoolModeException[];
  devices: DeviceState[];
  emergency: EmergencyState;
  announcements: Announcement[];
  reminders: Reminder[];
  payments: PaymentReminder[];
  verifications: VerificationRequest[];
  careQuestions: CareQuestion[];
  careSurveys: CareSurvey[];
  careResponses: CareResponse[];
  careRequests: CareRequest[];
  /** Bola ovozi sozlamalari; `null` — saqlanmagan (standart qiymatlar). */
  careSettings: CareSettings | null;
  /** Sokin soatlar (TZ U41); yo'q — standart (`DEFAULT_NOTIFY_POLICY`). Eski saqlangan bazada maydon bo'lmasligi mumkin. */
  notifyPolicy?: NotifyPolicy | null;
  materials: LearningMaterial[];
  assignments: LearningAssignment[];
  /** Yozma vazifalar bo'yicha o'quvchilar topshirgan ishlar. */
  submissions: SubmissionRecord[];
  activity: ClassActivity[];
  audit: AuditLog[];
  /** Psixologik testlar: maktabning o'z / import qilingan testlari (shablonlar kodda). */
  psychTests: PsychTest[];
  psychTemplateState: Record<TemplateId, TemplateState>;
  psychAssignments: PsychAssignment[];
  /** Saqlangan natijalar (ilova, import, qo'lda). O'tgan choraklar `psychHistory` dan hisoblanadi. */
  psychResults: PsychResult[];
  psychHistory: PsychHistoryConfig;
  /** Xodim bildirishnomalari (xavfsizlik signali, test yakunlandi) — max 200. */
  notifications: StaffNotification[];
  /** O'qilganlik (TZ U44, backend `school_notification_reads`): kalit `id@at` yoki `*` (hammasi). Eski bazada yo'q. */
  notificationReads?: { staffId: string; key: string; readAt: string }[];
  studentNotes: StudentNote[];
  /** Sinflarning haftalik dars jadvali (sinfga bitta yozuv). */
  timetables: TimetableRecord[];
  /** Kirish (5-bosqich): bola profiliga ulanish, kirish ma'lumotlari holati, 6 xonali kodlar, so'rovlar. Parol saqlanmaydi. */
  access: AccessTables;
  /** Ota-onalar xodimga yozgan xabarlar (har xodim faqat o'zinikini ko'radi). */
  parentThreads: MockParentThread[];
  /** NFC kartalar va kiosk tegishlari jurnali (max 500). */
  cards: MockCard[];
  cardTaps: MockCardTap[];
  /** Karta partiyasi: bosmaxonaga yuboriladigan, chipi hali bog'lanmagan raqamlar. */
  cardReservations: MockCardReservation[];
  /** Xodim kartalari va ish kunlari (tabel). `staffSim` — demo simulyatori qaysi kungacha yurgan. */
  staffCards: MockStaffCard[];
  staffCardReservations?: MockStaffCardReservation[];
  staffDays: MockStaffDay[];
  staffSim?: { date: string };
  /** «Parvoz Gate» kirish nuqtasi qurilmalari (o'chirilganlari saqlanmaydi). */
  gateDevices: MockGateDevice[];
  /** Dars yuklamasi (TZ P14) — fan o'qituvchisi sinf doirasi shu jadvaldan (`staff-scope.ts`). */
  teachingAssignments: MockTeachingAssignment[];
  /** Maktab fanlari (lug'atda yo'q). Eski saqlangan bazada yo'q — bo'sh ro'yxat deb o'qiladi. */
  customSubjects?: MockCustomSubject[];
  /** Dars o'rinbosarlari (TZ U37). Eski saqlangan bazada yo'q — bo'sh ro'yxat deb o'qiladi. */
  substitutions?: MockSubstitution[];
  /** Simulyator holati: qaysi sana va qaysi daqiqagacha qayta ishlangan. */
  sim: { date: string; processedUntilMinute: number };
};

export type DbSnapshot = {
  schemaVersion: number;
  seed: number;
  generatedAt: string;
  /** Seed qaysi "bugun"ga nisbatan yaratilgan (nisbiy sanalar uchun). */
  baseDate: string;
  tables: Tables;
};
