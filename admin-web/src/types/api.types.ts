/**
 * Parvoz Backend API types
 * Swagger /api/docs-json'dan moslangan.
 */

// ─── Auth ───────────────────────────────────────────────────────
export interface AdminUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  moderatorRoleKey: string;
  permissions: string[];
  isFullAccess: boolean;
  status: 'active' | 'blocked';
  lastActivityAt: string | null;
  twoFactorEnabled: boolean;
}

export interface LoginResponse {
  access_token?: string;
  accessToken?: string;
  refresh_token?: string;
  refreshToken?: string;
  user?: AdminUser;
  requires2fa?: boolean;
  challengeId?: string;
  maskedPhone?: string;
}

export interface TwoFactorVerifyResponse {
  access_token: string;
  accessToken: string;
  refresh_token?: string;
  refreshToken?: string;
  user: AdminUser;
  usedBackupCode: boolean;
  remainingBackupCodes: number;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  remainingBackupCodes: number;
}

// ─── Generic ────────────────────────────────────────────────────
/**
 * Backend ikki xil pagination formatdan foydalanadi:
 *  - users/moderators: { items, page, totalPages, total }  (flat)
 *  - content/payments: { items, pagination: { page, totalPages, total, limit } }
 * normalizePagination() ikkalasini bitta shaklga keltiradi.
 */
export interface Paginated<T> {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
}

export interface RawPaginated<T> {
  items: T[];
  page?: number;
  totalPages?: number;
  total?: number;
  pagination?: { page: number; totalPages: number; total: number; limit: number };
}

export function normalizePagination<T>(raw: RawPaginated<T>): Paginated<T> {
  if (raw.pagination) {
    return {
      items: raw.items,
      page: raw.pagination.page,
      totalPages: raw.pagination.totalPages,
      total: raw.pagination.total,
    };
  }
  return {
    items: raw.items,
    page: raw.page ?? 1,
    totalPages: raw.totalPages ?? 1,
    total: raw.total ?? raw.items.length,
  };
}

// ─── Dashboard ──────────────────────────────────────────────────
export interface DashboardSummary {
  todayLogins: number;
  videosUploaded: number;
  audiobooks: number;
  activeContests: number;
  paidPlanBuyers: number;
}

export interface DashboardChart {
  headlineTotal: number;
  changePercent: number;
  labels: string[];
  series: Array<{ name: string; data: number[]; color?: string }>;
}

export interface DashboardData {
  summary: DashboardSummary;
  trends: DashboardSummary;
  charts: {
    usersGrowth: DashboardChart;
    activeUsers: DashboardChart;
  };
}

// ─── Users ──────────────────────────────────────────────────────
export type UserKind = 'parent' | 'child';
export type UserRole = 'PARENT' | 'CHILD';

export interface AdminUserListItem {
  id: string;
  kind: UserKind;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole | string;
  status: 'active' | 'blocked';
  plan: string;
  planLabel: string;
  lastActivityAt: string | null;
  avatarUrl: string | null;
}

/** Ota-ona "Batafsil" — GET /admin/users/:id */
export interface AdminUserDetail {
  id: string;
  kind: 'parent';
  role: UserRole | string;
  name: string;
  phone: string | null;
  email: string | null;
  telegramId: string | null;
  avatarUrl: string | null;
  language: string | null;
  status: 'active' | 'blocked';
  trialUsed: boolean;
  lastActivityAt: string;
  createdAt: string;
  subscription: {
    id: string;
    planId: string | null;
    planName: string;
    tier: string;
    isTrial: boolean;
    startedAt: string | null;
    expiresAt: string | null;
  } | null;
  paymentsCount: number;
  children: Array<{
    id: string;
    name: string;
    age: number | null;
    familyCode: string | null;
    isConnected: boolean;
    lastSeenAt: string | null;
    avatarUrl: string | null;
  }>;
  childrenCount: number;
}

/** Bola "Batafsil" — GET /admin/users/child-profiles/:id */
export interface AdminChildProfile {
  id: string;
  kind: 'child';
  name: string;
  age: number | null;
  gender: string | null;
  region: string | null;
  photoPath: string | null;
  familyCode: string | null;
  isConnected: boolean;
  lastSeenAt: string | null;
  pairedAt: string | null;
  device: {
    model: string | null;
    androidVersion: string | null;
    appVersion: string | null;
    batteryLevel: number | null;
    isCharging: boolean | null;
    wifiName: string | null;
  };
  phone: string | null;
  parent: { id: string; name: string | null; phone: string | null } | null;
  interests: string[];
  profile: {
    xp: number;
    level: number;
    status: string;
    streakDays: number;
    donBalance: number;
  } | null;
  recentXpEvents: Array<{
    id: string;
    type: string;
    xpDelta: number;
    donDelta: number;
    createdAt: string;
  }>;
  createdAt: string;
}

/** POST /admin/users/:id/grant-subscription natijasi */
export interface GrantSubscriptionResult {
  ok: true;
  subscriptionId: string;
  planName: string;
  expiresAt: string;
  /** Faol obuna bor edi — muddat uzaytirildi (yangi yaratilmadi). */
  extended: boolean;
}

// ─── Moderators ─────────────────────────────────────────────────
export interface Moderator {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  moderatorRoleKey: string;
  permissions: string[];
  status: 'active' | 'blocked';
  lastActivityAt: string | null;
  twoFactorEnabled: boolean;
  createdAt: string;
}

// ─── Content ────────────────────────────────────────────────────
export type ContentStatus = 'pending' | 'approved' | 'rejected' | 'hidden';

export interface Video {
  id: string;
  title: string;
  description: string | null;
  url: string;
  thumbnail: string | null;
  durationSec: number | null;
  ageFrom: number;
  ageTo: number;
  category: string | null;
  categoryId: string | null;
  planRequired: string;
  level: string | null;
  status: ContentStatus;
  featured: boolean;
  views: number;
  likes: number;
  xpReward: number;
  storageKey?: string | null;
  thumbStorageKey?: string | null;
  createdAt: string;
}

export interface Audiobook {
  id: string;
  title: string;
  author: string;
  description: string | null;
  audioUrl: string;
  thumbnail: string | null;
  durationSec: number | null;
  partsCount: number;
  ageFrom: number;
  ageTo: number;
  category: string | null;
  // Backend `rowOf()` (audiobooks.service.ts:60,65) bularni HAR DOIM
  // qaytaradi, lekin tipda yo'q edi — shu sabab tahrirlash oynasini
  // yozib bo'lmasdi. `category` — ko'rsatish uchun nom, `categoryId` —
  // saqlash uchun ID; ikkalasi ALOHIDA maydon.
  categoryId: string | null;
  xpReward: number;
  planRequired: string;
  status: ContentStatus;
  storageKey?: string | null;
  thumbStorageKey?: string | null;
  listens: number;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  description: string | null;
  pdfUrl: string | null;
  coverUrl: string | null;
  pages: number;
  ageFrom: number;
  ageTo: number;
  category: string;
  planRequired: string;
  status: ContentStatus;
  storageKey?: string | null;
  thumbStorageKey?: string | null;
  reads: number;
  createdAt: string;
}

export interface Article {
  id: string;
  title: string;
  body: string;
  coverPath: string | null;
  ageFrom: number;
  ageTo: number;
  category: string | null;
  status: ContentStatus;
  views: number;
  likes: number;
  createdAt: string;
}

export interface ContentCategory {
  id: string;
  kind: 'video' | 'audiobook' | 'book';
  slug: string;
  name: string;
  sortOrder: number;
}

// ─── Monetization ───────────────────────────────────────────────
export interface Plan {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceUzs: number;
  period: 'free' | 'monthly' | 'yearly';
  entitlementTier: 'free' | 'basic' | 'standard' | 'premium';
  badge: string | null;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface Promocode {
  id: string;
  code: string;
  discountPct: number;
  usageLimit: number;
  usedCount: number;
  expiresAt: string | null;
  status: 'active' | 'inactive' | 'archived';
  planId: string | null;
}

export interface Payment {
  id: string;
  userId: string | null;
  planId: string | null;
  planName: string | null;
  amount: number;
  method: 'click' | 'payme' | 'uzum_bank' | 'visa' | 'mastercard';
  status: 'success' | 'pending' | 'failed' | 'refunded' | 'cancelled';
  externalId: string | null;
  createdAt: string;
  paidAt: string | null;
}

// ─── Olympiads ──────────────────────────────────────────────────
export interface Olympiad {
  id: string;
  title: string;
  description: string | null;
  /** Banner rasmi kaliti (MinIO). Proxy: `GET /olympiad-images/:key`. */
  coverKey: string | null;
  subject: string;
  ageFrom: number;
  ageTo: number;
  type: 'test' | 'creative' | 'mixed';
  difficulty: string;
  /** Kerakli eng past tarif ('free' = "Barchasi" — hamma ko'radi). */
  planRequired: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  /** Testga ajratilgan TO'LIQ DON fondi (admin UI: "DON mukofoti"). */
  xpReward: number;
  status: 'draft' | 'published' | 'archived';
  /** Nechta bola ishlagan — o'chirish ogohlantirishi shundan. */
  participantCount: number;
  questionCount: number;
  createdAt: string;
}

// ─── Notifications ──────────────────────────────────────────────
export interface AdminNotification {
  id: string;
  title: string;
  message: string;
  targetType: 'all' | 'parents' | 'children' | 'premium' | 'age_group';
  imageUrl: string | null;
  deepLink: string | null;
  status: 'sent' | 'scheduled' | 'queued' | 'sending' | 'failed';
  scheduledAt: string | null;
  sentAt: string | null;
  deliveredCount: number;
  openedCount: number;
  clickedCount: number;
  createdAt: string;
}

// ─── Kelajak (savollar banki) ───────────────────────────────────
/** Ko'p tilli matn (docs/KELAJAK-REJA.md `L`): `ru`/`en` bo'lmasa ilova `uz`ni ko'rsatadi. */
export interface KelajakText {
  uz: string;
  ru?: string;
  en?: string;
}

export interface KelajakOption {
  value: number;
  label: KelajakText;
}

/** `AdminQuestionView` (§6). */
export interface KelajakQuestion {
  id: string;
  externalId: string;
  category: string;
  categoryName: KelajakText;
  ageGroup: string;
  text: KelajakText;
  answerType: string;
  /** `text` turida bo'sh massiv. */
  options: KelajakOption[];
  scoring: Record<string, unknown> | null;
  /** Yuqori qiymat = tashvish. */
  reverse: boolean;
  required: boolean;
  followUp: string | null;
  notes: string | null;
  reviewNote: string | null;
  sourceType: string;
  sourceName: string;
  sourceVersion: string;
  active: boolean;
  /** > 0 bo'lsa kategoriya/yosh/javob turi/variantlar/teskari belgisi o'zgarmaydi. */
  answerCount: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET /admin/kelajak/stats` (§6). */
export interface KelajakStats {
  total: number;
  active: number;
  inactive: number;
  needsReview: number;
  byCategory: Array<{ category: string; name: KelajakText | string; total: number; active: number }>;
  byAgeGroup: Array<{ ageGroup: string; total: number; active: number }>;
  byAnswerType: Array<{ answerType: string; total: number; active: number }>;
  sessions: { total: number; completed: number; completedLast7Days: number };
}

// ─── Learning (kunlik o'quv: mavzular katalogi) ─────────────────
/**
 * Backend `API_SUBJECTS` (backend/src/modules/learning/domain/subjects.ts).
 * DB enum katta harfda (`MATH`), API esa kichik harfda (`math`) ishlaydi.
 */
export type LearningSubject =
  | 'math'
  | 'native'
  | 'english'
  | 'russian'
  | 'history'
  | 'biology'
  | 'chemistry'
  | 'physics'
  | 'geography'
  | 'informatics';

export type LearningTopicStatus = 'ACTIVE' | 'HIDDEN';

/** Mavzu nomi: `uz` majburiy, `ru`/`en` bo'lmasa ilova `uz`ni ko'rsatadi. */
export interface LearningTopicTitle {
  uz: string;
  ru?: string;
  en?: string;
}

/** Ko'p tilli matn, hamma til ixtiyoriy (mavzu maqsadi, savol matni). */
export interface LearningText {
  uz?: string;
  ru?: string;
  en?: string;
}

/** `GET /admin/learning/topics` elementi. */
export interface LearningTopic {
  id: string;
  subject: LearningSubject;
  /** Fan ichida noyob (`^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 80). */
  key: string;
  title: LearningTopicTitle;
  /** Bola mavzu sahifasida ko'radigan o'quv maqsadi. */
  goal: LearningText | null;
  minGrade: number;
  maxGrade: number;
  position: number;
  status: LearningTopicStatus;
  /** Mavzuga biriktirilgan FAOL savollar soni (backend shuni qaytarishi shart). */
  questionCount: number;
  createdAt: string;
  updatedAt: string;
}

export type LearningQuestionStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

/**
 * `GET /admin/learning/questions` qatori (admin-learning `row()` + `topicId`).
 * Faqat ro'yxatda ishlatiladigan maydonlar; `topic` — eski erkin matnli mavzu.
 */
export interface LearningQuestion {
  id: string;
  externalId: string | null;
  subject: LearningSubject;
  difficulty: number;
  minGrade: number;
  maxGrade: number;
  topic: LearningText;
  prompt: LearningText;
  status: LearningQuestionStatus;
  /** Biriktirilgan mavzu; `null` — mavzusiz. */
  topicId: string | null;
  answers: number;
  correctRate: number | null;
}

// ─── Audit Log ──────────────────────────────────────────────────
export interface AuditLogEntry {
  id: string;
  moderatorId: string | null;
  email: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  status: 'success' | 'failure';
  ipAddress: string | null;
  userAgent: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

// ─── Errors ─────────────────────────────────────────────────────
export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

// ───────────────────────── SCHOOLS (Parvoz maktablari) ─────────────────────────
// Kontrakt: backend `admin/admin-schools` (`manage_schools` ruxsati).

export type SchoolStaffRole = 'DIRECTOR' | 'ADMIN' | 'ACADEMIC_DEPUTY' | 'HOMEROOM' | 'PSYCHOLOGIST' | 'DUTY' | 'TEACHER' | 'ACCOUNTANT';

/** Admin boshqaradigan hisob: direktor yoki himoyalangan rol (psixolog). */
export interface AdminSchoolAccount {
  id: string;
  fullName: string;
  role: SchoolStaffRole;
  position: string;
  username: string | null;
  active: boolean;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminSchool {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  status: 'ACTIVE' | 'SUSPENDED';
  /** «Parvoz Ustoz» ilovasi shu maktabda yoqilgan (o'chirilsa — telefonlar to'xtaydi, panel ishlayveradi). */
  ustozEnabled: boolean;
  /** «Namuna maktabi» (TZ P23): sintetik demo maktab — har kecha tiklanadi, hisobotlarga kirmaydi. */
  isDemo: boolean;
  academicYear: string;
  createdAt: string;
  counts: { classes: number; students: number; staff: number; linkedGuardians: number };
  accounts: AdminSchoolAccount[];
}

/** Vaqtinchalik parol — faqat shu javobda, bir marta. */
export interface AdminSchoolCredentials {
  schoolCode: string;
  username: string;
  temporaryPassword: string;
  account: AdminSchoolAccount;
}
