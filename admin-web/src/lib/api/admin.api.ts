/**
 * Admin API methods — typed wrappers around the NestJS backend.
 *
 * Har bir method bitta domain (auth/users/content/...) ichida.
 * Backend Swagger endpointlariga 1:1 mos.
 */
import { api } from './client';
import { normalizePagination } from '@/types/api.types';
import type {
  AdminNotification,
  AdminSchool,
  AdminSchoolCredentials,
  AdminUser,
  AdminUserListItem,
  AdminUserDetail,
  AdminChildProfile,
  GrantSubscriptionResult,
  Audiobook,
  AuditLogEntry,
  Book,
  Article,
  ContentCategory,
  DashboardData,
  KelajakOption,
  KelajakQuestion,
  KelajakStats,
  KelajakText,
  LearningQuestion,
  LearningQuestionStatus,
  LearningSubject,
  LearningText,
  LearningTopic,
  LearningTopicStatus,
  LearningTopicTitle,
  LoginResponse,
  Moderator,
  Olympiad,
  Paginated,
  Payment,
  Plan,
  Promocode,
  RawPaginated,
  SchoolStaffRole,
  TwoFactorStatus,
  TwoFactorVerifyResponse,
  Video,
} from '@/types/api.types';

// ───────────────────────── AUTH ─────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post<LoginResponse>('/admin/auth/login', { email, password }),

  verify2fa: (challengeId: string, code: string) =>
    api.post<TwoFactorVerifyResponse>('/admin/auth/2fa/verify', { challengeId, code }),

  me: () => api.get<AdminUser>('/admin/auth/staff-me'),

  logout: () => api.post<{ ok: boolean }>('/admin/auth/logout'),

  twoFactor: {
    status: () => api.get<TwoFactorStatus>('/admin/auth/2fa/status'),
    setup: () => api.post<{ secret: string; otpauthUri: string }>('/admin/auth/2fa/setup'),
    enable: (code: string) =>
      api.post<{ enabled: boolean; backupCodes: string[] }>('/admin/auth/2fa/enable', { code }),
    disable: (password: string, code?: string) =>
      api.post<{ disabled: boolean }>('/admin/auth/2fa/disable', { password, code }),
  },

  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ ok: boolean }>('/admin/auth/change-password', { currentPassword, newPassword }),
};

// ───────────────────────── DASHBOARD ─────────────────────────
export const dashboardApi = {
  stats: (params?: { from?: string; to?: string }) =>
    api.get<DashboardData>('/admin/dashboard', { params }),
};

// ───────────────────────── USERS ─────────────────────────
export interface UsersListParams {
  q?: string;
  role?: string;
  status?: string;
  plan?: string;
  page?: number;
  limit?: number;
}

export const usersApi = {
  list: (params: UsersListParams = {}) =>
    api
      .get<RawPaginated<AdminUserListItem>>('/admin/users', { params })
      .then(normalizePagination),

  detail: (id: string) => api.get<AdminUserDetail>(`/admin/users/${id}`),

  // Backend: AdminUsersController('admin/users') + @Get('child-profiles/:id')
  // → yo'l /admin/users/child-profiles/:id (oldin /admin/child-profiles edi — 404).
  childProfile: (id: string) => api.get<AdminChildProfile>(`/admin/users/child-profiles/${id}`),

  block: (id: string) => api.post(`/admin/users/${id}/block`),
  unblock: (id: string) => api.post(`/admin/users/${id}/unblock`),
  warn: (id: string, message: string) =>
    api.post<{ ok: true; target: 'parent' | 'child'; delivered: number }>(
      `/admin/users/${id}/warn`,
      { message },
    ),
  // Sovg'a — tanlangan tarifni N kun bepul (demo). Faqat ota-ona.
  grantSubscription: (id: string, data: { planId: string; days: number; note?: string }) =>
    api.post<GrantSubscriptionResult>(`/admin/users/${id}/grant-subscription`, data),
  // Foydalanuvchini VA barcha ma'lumotini serverdan butunlay o'chiradi
  // (qaytarib bo'lmaydi) — backend DB'da kaskad o'chiradi.
  remove: (id: string) => api.delete(`/admin/users/${id}`),
};

// ───────────────────────── MODERATORS ─────────────────────────
export const moderatorsApi = {
  list: (params?: { page?: number; limit?: number; q?: string }) =>
    api.get<RawPaginated<Moderator>>('/admin/moderators', { params }).then(normalizePagination),
  detail: (id: string) => api.get<Moderator>(`/admin/moderators/${id}`),
  create: (data: { name: string; email: string; phone?: string; moderatorRoleKey: string; password: string; permissions?: string[] }) =>
    api.post<Moderator>('/admin/moderators', data),
  update: (id: string, data: Partial<Moderator>) => api.patch<Moderator>(`/admin/moderators/${id}`, data),
  block: (id: string) => api.post(`/admin/moderators/${id}/block`),
  unblock: (id: string) => api.post(`/admin/moderators/${id}/unblock`),
  resetPassword: (id: string) =>
    api.post<{ password: string }>(`/admin/moderators/${id}/reset-password`),
  remove: (id: string) => api.delete(`/admin/moderators/${id}`),
};

// ───────────────────────── CONTENT ─────────────────────────
export interface ContentListParams {
  page?: number;
  limit?: number;
  status?: string;
  category?: string;
  categoryId?: string;
}

export const contentApi = {
  videos: {
    list: (params: ContentListParams = {}) =>
      api.get<RawPaginated<Video>>('/admin/videos', { params }).then(normalizePagination),
    detail: (id: string) => api.get<Video>(`/admin/videos/${id}`),
    create: (data: Partial<Video>) => api.post<Video>('/admin/videos', data),
    update: (id: string, data: Partial<Video>) => api.patch<Video>(`/admin/videos/${id}`, data),
    /** Multipart: videoFile + thumbnailFile? + metadata JSON */
    upload: (videoFile: File, metadata: Record<string, unknown>, thumbnailFile?: File | null, onProgress?: (p: number) => void) => {
      const form = new FormData();
      form.append('videoFile', videoFile);
      if (thumbnailFile) form.append('thumbnailFile', thumbnailFile);
      form.append('metadata', JSON.stringify(metadata));
      return api.postForm<Video>('/admin/videos/upload', form, onProgress);
    },
    approve: (id: string) => api.post(`/admin/videos/${id}/approve`),
    reject: (id: string) => api.post(`/admin/videos/${id}/reject`),
    remove: (id: string) => api.delete(`/admin/videos/${id}`),
  },
  audiobooks: {
    list: (params: ContentListParams = {}) =>
      api.get<RawPaginated<Audiobook>>('/admin/audiobooks', { params }).then(normalizePagination),
    detail: (id: string) => api.get<Audiobook>(`/admin/audiobooks/${id}`),
    create: (data: Partial<Audiobook>) => api.post<Audiobook>('/admin/audiobooks', data),
    upload: (audioFile: File, metadata: Record<string, unknown>, thumbnailFile?: File | null, onProgress?: (p: number) => void) => {
      const form = new FormData();
      form.append('audioFile', audioFile);
      if (thumbnailFile) form.append('thumbnailFile', thumbnailFile);
      form.append('metadata', JSON.stringify(metadata));
      return api.postForm<Audiobook>('/admin/audiobooks/upload', form, onProgress);
    },
    // Backend `PATCH /admin/audiobooks/:id` (UpdateAudiobookDto) ALLAQACHON
    // bor edi, faqat shu klient metodi yo'q edi — shuning uchun panelda
    // audiokitobni tahrirlash imkoni yo'q edi (videolarda bor, 121-qator).
    // Ayniqsa `planRequired`ni tuzatib bo'lmasdi: noto'g'ri tarif bilan
    // yuklangan kitob bolaga umuman ko'rinmaydi va uni o'zgartirishning
    // yagona yo'li o'chirib qayta yuklash edi.
    update: (id: string, data: Partial<Audiobook>) =>
      api.patch<Audiobook>(`/admin/audiobooks/${id}`, data),
    approve: (id: string) => api.post(`/admin/audiobooks/${id}/approve`),
    reject: (id: string) => api.post(`/admin/audiobooks/${id}/reject`),
    remove: (id: string) => api.delete(`/admin/audiobooks/${id}`),
  },
  books: {
    list: (params: ContentListParams = {}) =>
      api.get<RawPaginated<Book>>('/admin/books', { params }).then(normalizePagination),
    detail: (id: string) => api.get<Book>(`/admin/books/${id}`),
    create: (data: Partial<Book>) => api.post<Book>('/admin/books', data),
    upload: (pdfFile: File, metadata: Record<string, unknown>, coverFile?: File | null, onProgress?: (p: number) => void) => {
      const form = new FormData();
      form.append('pdfFile', pdfFile);
      if (coverFile) form.append('coverFile', coverFile);
      form.append('metadata', JSON.stringify(metadata));
      return api.postForm<Book>('/admin/books/upload', form, onProgress);
    },
    approve: (id: string) => api.post(`/admin/books/${id}/approve`),
    reject: (id: string) => api.post(`/admin/books/${id}/reject`),
    remove: (id: string) => api.delete(`/admin/books/${id}`),
  },
  articles: {
    list: (params: ContentListParams = {}) =>
      api.get<RawPaginated<Article>>('/admin/articles', { params }).then(normalizePagination),
    detail: (id: string) => api.get<Article>(`/admin/articles/${id}`),
    create: (data: Partial<Article>) => api.post<Article>('/admin/articles', data),
    update: (id: string, data: Partial<Article>) => api.patch<Article>(`/admin/articles/${id}`, data),
    approve: (id: string) => api.post(`/admin/articles/${id}/approve`),
    reject: (id: string) => api.post(`/admin/articles/${id}/reject`),
    remove: (id: string) => api.delete(`/admin/articles/${id}`),
  },
  categories: {
    list: (kind?: string) =>
      api.get<ContentCategory[]>('/admin/categories', { params: kind ? { kind } : {} }),
    create: (data: Partial<ContentCategory>) => api.post<ContentCategory>('/admin/categories', data),
    update: (id: string, data: Partial<ContentCategory>) =>
      api.patch<ContentCategory>(`/admin/categories/${id}`, data),
    remove: (id: string) => api.delete(`/admin/categories/${id}`),
  },
};

// ───────────────────────── MONETIZATION ─────────────────────────
export const monetizationApi = {
  plans: {
    list: () => api.get<Plan[]>('/admin/monetization/plans'),
    create: (data: Partial<Plan>) => api.post<Plan>('/admin/monetization/plans', data),
    update: (id: string, data: Partial<Plan>) =>
      api.patch<Plan>(`/admin/monetization/plans/${id}`, data),
  },
  promocodes: {
    list: () => api.get<Promocode[]>('/admin/monetization/promocodes'),
    create: (data: Partial<Promocode>) => api.post<Promocode>('/admin/monetization/promocodes', data),
    update: (id: string, data: Partial<Promocode>) =>
      api.patch<Promocode>(`/admin/monetization/promocodes/${id}`, data),
  },
  payments: {
    list: (params: { page?: number; limit?: number; status?: string; method?: string } = {}) =>
      api.get<RawPaginated<Payment>>('/admin/monetization/payments', { params }).then(normalizePagination),
  },
};

// ───────────────────────── NOTIFICATIONS ─────────────────────────
export const notificationsApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<RawPaginated<AdminNotification>>('/admin/notifications', { params }).then(normalizePagination),
  history: () => api.get<AdminNotification[]>('/admin/notifications/history'),
  stats: () =>
    api.get<{ total: number; delivered: number; opened: number; clicked: number }>(
      '/admin/notifications/stats',
    ),
  detail: (id: string) => api.get<AdminNotification>(`/admin/notifications/${id}`),
  remove: (id: string) => api.delete(`/admin/notifications/${id}`),
  create: (data: {
    title: string;
    message: string;
    targetType: string;
    filters?: Record<string, unknown>;
    imageUrl?: string;
    deepLink?: string;
    scheduledAt?: string;
  }) => api.post<AdminNotification>('/admin/notifications', data),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.postForm<{ url: string }>('/admin/notifications/upload-image', form);
  },
  aiGenerate: () =>
    api.post<Array<{ title: string; message: string; targetType?: string }>>(
      '/admin/notifications/ai-generate',
    ),
};

// ───────────────────────── OLYMPIADS ─────────────────────────
export const olympiadsApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<RawPaginated<Olympiad>>('/admin/olympiads', { params }).then(normalizePagination),
  detail: (id: string) => api.get<Olympiad>(`/admin/olympiads/${id}`),
  create: (data: OlympiadCreatePayload) => api.post<Olympiad>('/admin/olympiads', data),
  update: (id: string, data: Partial<OlympiadCreatePayload>) =>
    api.patch<Olympiad>(`/admin/olympiads/${id}`, data),
  publish: (id: string) => api.post(`/admin/olympiads/${id}/publish`),
  /** Arxivlash — bola ro'yxatidan yo'qoladi, natijalar SAQLANADI. */
  archive: (id: string) => api.post(`/admin/olympiads/${id}/archive`),
  /** Chop etishni bekor qilish → qoralama. Bola ko'rmaydi, natijalar saqlanadi. */
  unpublish: (id: string) => api.post(`/admin/olympiads/${id}/unpublish`),
  /**
   * BUTUNLAY o'chirish. DIQQAT: `OlympiadAttempt` va `OlympiadQuestion`
   * `onDelete: Cascade` bilan bog'langan — bolalarning ishlagan natijalari
   * ham yo'q bo'ladi. Yig'ilgan DON/XP saqlanadi (`XpEvent` olympiadga FK
   * bilan bog'lanmagan). Yashirish kerak bo'lsa `archive` ishlating.
   */
  remove: (id: string) => api.delete(`/admin/olympiads/${id}`),
  leaderboard: (id: string, limit = 100) =>
    api.get(`/admin/olympiads/${id}/leaderboard`, { params: { limit } }),
  // Savol rasmini MinIO'ga yuklaydi, `key` qaytaradi (savol payloadiga qo'shiladi).
  uploadQuestionImage: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.postForm<{ key: string }>('/admin/olympiads/question-image', form);
  },
};

export interface OlympiadQuestionInput {
  text: string;
  options: string[];
  /** Har variant uchun ixtiyoriy rasm kaliti (options bilan parallel, "" = matn). */
  optionImages?: string[];
  correctIndex: number;
  points: number;
  imageKey?: string | null;
}

export interface OlympiadCreatePayload {
  title: string;
  /** `null` — tavsifni tozalash (backend DTO: `string | null`). */
  description?: string | null;
  coverKey?: string | null;
  subject: string;
  ageFrom: number;
  ageTo: number;
  type: string;
  difficulty: string;
  /** Kerakli eng past tarif ('free' = "Barchasi"). Ixtiyoriy — default 'free'. */
  planRequired?: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  xpReward: number;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  hideResults: boolean;
  allowBack: boolean;
  certificateEnabled: boolean;
  questions: OlympiadQuestionInput[];
}

// ───────────────────────── KELAJAK (savollar banki) ─────────────────────────
// Kontrakt: docs/KELAJAK-REJA.md §6, `manage_learning` ruxsati.
export interface KelajakListParams {
  page?: number;
  /** Backend ≤100. */
  limit?: number;
  category?: string;
  ageGroup?: string;
  active?: 'true' | 'false';
  answerType?: string;
  sourceType?: string;
  q?: string;
}

export interface KelajakQuestionCreatePayload {
  /** Ixtiyoriy (`^[A-Z0-9-]{3,40}$`, `PARVOZ-` band); berilmasa backend `ADMIN-` + 8 belgi beradi. */
  externalId?: string;
  category: string;
  ageGroup: string;
  text: KelajakText;
  answerType: string;
  /** `text` turida `[]`. */
  options: KelajakOption[];
  /**
   * Ball o'lchami: career_interest — `{method, dimension: R|I|A|S|E|C, min, max}`
   * (majburiy); career_lab — `riasec`; wellbeing/safety — `signal`. Berilmasa `null`.
   */
  scoring?: Record<string, unknown> | null;
  reverse: boolean;
  /** `text` turida hech qachon `true` emas. */
  required: boolean;
  followUp?: string | null;
  notes?: string | null;
  reviewNote?: string | null;
  active: boolean;
}

/**
 * PATCH — faqat o'zgargan maydonlar. `answerCount > 0` (yoki savol bugungi
 * ochiq sessiyada) bo'lsa backend faqat `text`, `notes`, `reviewNote`,
 * `followUp`, `required`, `active`ni qabul qiladi (aks holda 409
 * `QUESTION_IN_USE`). `null` — maydonni tozalash.
 */
export type KelajakQuestionPatch = Partial<Omit<KelajakQuestionCreatePayload, 'externalId'>>;

export const kelajakApi = {
  stats: () => api.get<KelajakStats>('/admin/kelajak/stats'),
  list: (params: KelajakListParams = {}) =>
    api
      .get<RawPaginated<KelajakQuestion>>('/admin/kelajak/questions', { params })
      .then(normalizePagination),
  detail: (id: string) => api.get<KelajakQuestion>(`/admin/kelajak/questions/${id}`),
  create: (data: KelajakQuestionCreatePayload) =>
    api.post<KelajakQuestion>('/admin/kelajak/questions', data),
  update: (id: string, data: KelajakQuestionPatch) =>
    api.patch<KelajakQuestion>(`/admin/kelajak/questions/${id}`, data),
};

// ───────────────────────── LEARNING (mavzular katalogi) ─────────────────────────
// Kontrakt: `manage_learning` ruxsati; fan qiymatlari kichik harfda (`math`).
export interface LearningTopicListParams {
  subject?: LearningSubject;
  status?: LearningTopicStatus;
}

export interface LearningTopicCreatePayload {
  subject: LearningSubject;
  /** `^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 80; fan ichida noyob (aks holda 409). */
  key: string;
  title: LearningTopicTitle;
  /** Berilmasa maqsad yo'q. */
  goal?: LearningText;
  /** 1–11, `minGrade ≤ maxGrade`. */
  minGrade: number;
  maxGrade: number;
  /** Berilmasa backend oxiriga qo'shadi. */
  position?: number;
  /** Berilmasa backend belgilaydi. */
  status?: LearningTopicStatus;
}

/** PATCH — faqat o'zgargan maydonlar; fan o'zgarmaydi, `goal: null` maqsadni tozalaydi. */
export type LearningTopicPatch = Partial<Omit<LearningTopicCreatePayload, 'subject' | 'goal'>> & {
  goal?: LearningText | null;
};

export interface LearningTopicReorderPayload {
  subject: LearningSubject;
  /** Shu fanning BARCHA mavzu ID'lari — yangi tartibda. */
  ids: string[];
}

export interface LearningQuestionListParams {
  page?: number;
  /** Backend ≤100. */
  limit?: number;
  subject?: LearningSubject;
  status?: LearningQuestionStatus;
  /** Faqat shu mavzuga biriktirilgan savollar. */
  topicId?: string;
  q?: string;
}

/** Kontrakt massiv qaytaradi; admin-learning ro'yxatlariga o'xshab `{ items }` kelsa ham ishlaydi. */
const toTopicArray = (raw: LearningTopic[] | { items: LearningTopic[] }): LearningTopic[] =>
  Array.isArray(raw) ? raw : raw.items;

export const learningTopicsApi = {
  list: (params: LearningTopicListParams = {}) =>
    api
      .get<LearningTopic[] | { items: LearningTopic[] }>('/admin/learning/topics', { params })
      .then(toTopicArray),
  create: (data: LearningTopicCreatePayload) =>
    api.post<LearningTopic>('/admin/learning/topics', data),
  update: (id: string, data: LearningTopicPatch) =>
    api.patch<LearningTopic>(`/admin/learning/topics/${id}`, data),
  reorder: (payload: LearningTopicReorderPayload) =>
    api.post<unknown>('/admin/learning/topics/reorder', payload).then(() => undefined),
  /** Savollarni mavzuga biriktiradi (faqat shu fan savollari). */
  linkQuestions: (id: string, questionIds: string[]) =>
    api
      .post<unknown>(`/admin/learning/topics/${id}/questions`, { questionIds })
      .then(() => undefined),
};

export const learningQuestionsApi = {
  /** `signal` — TanStack Query bekor qilganda so'rov ham bekor bo'ladi. */
  list: (params: LearningQuestionListParams = {}, signal?: AbortSignal) =>
    api
      .get<RawPaginated<LearningQuestion>>('/admin/learning/questions', { params, signal })
      .then(normalizePagination),
};

// ───────────────────────── ANALYTICS ─────────────────────────
export const analyticsApi = {
  overview: () => api.get('/admin/analytics'),
  videos: () => api.get('/admin/analytics/videos'),
  monetization: () => api.get('/admin/analytics/monetization'),
};

// ───────────────────────── AUDIT LOG ─────────────────────────
export const auditApi = {
  list: (params?: {
    page?: number;
    limit?: number;
    moderatorId?: string;
    action?: string;
    from?: string;
    to?: string;
  }) => api.get<RawPaginated<AuditLogEntry>>('/admin/audit-log', { params }).then(normalizePagination),
  // Backend `{ actions: string[] }` qaytaradi — massivni ajratamiz (aks holda
  // sahifada `actions.map` xato beradi).
  actions: () =>
    api.get<{ actions: string[] }>('/admin/audit-log/actions').then((r) => r.actions ?? []),
};

// ───────────────────────── SECURITY SETTINGS (IP allowlist) ──────────
export interface AdminSecuritySettings {
  ipAllowlistEnabled: boolean;
  ipAllowlist: string[];
  currentIp: string;
}

export const securitySettingsApi = {
  get: () => api.get<AdminSecuritySettings>('/admin/security-settings'),
  update: (data: { ipAllowlistEnabled?: boolean; ipAllowlist?: string[] }) =>
    api.patch<AdminSecuritySettings>('/admin/security-settings', data),
};

// ───────────────────────── SCHOOLS (Parvoz maktablari) ─────────────────────────
// Kontrakt: `manage_schools`; vaqtinchalik parol yaratish / tiklash javobida bir marta qaytadi.
export interface SchoolListParams {
  q?: string;
  page?: number;
  limit?: number;
}

export interface CreateSchoolPayload {
  code: string;
  name: string;
  shortName?: string;
  city: string;
  director: { fullName: string; username: string };
}

export interface AddSchoolStaffPayload {
  /** Faqat DIRECTOR yoki PSYCHOLOGIST — qolganlarini direktor panelda qo'shadi. */
  role: Extract<SchoolStaffRole, 'DIRECTOR' | 'PSYCHOLOGIST'>;
  fullName: string;
  username: string;
  position?: string;
}

export interface ResetSchoolPasswordPayload {
  resetTotp?: boolean;
  /** Faqat xodimning logini yo'q bo'lsa. */
  username?: string;
}

export const schoolsApi = {
  list: (params: SchoolListParams = {}) =>
    api.get<RawPaginated<AdminSchool>>('/admin/schools', { params }).then(normalizePagination),
  detail: (id: string) => api.get<AdminSchool>(`/admin/schools/${id}`),
  create: (data: CreateSchoolPayload) =>
    api.post<{ school: AdminSchool; credentials: AdminSchoolCredentials }>('/admin/schools', data),
  addStaff: (schoolId: string, data: AddSchoolStaffPayload) =>
    api.post<AdminSchoolCredentials>(`/admin/schools/${schoolId}/staff`, data),
  resetPassword: (schoolId: string, staffId: string, data: ResetSchoolPasswordPayload = {}) =>
    api.post<AdminSchoolCredentials>(`/admin/schools/${schoolId}/staff/${staffId}/reset-password`, data),
  /** «Parvoz Ustoz» maktab bo'yicha kaliti. */
  setUstoz: (schoolId: string, enabled: boolean) => api.patch<AdminSchool>(`/admin/schools/${schoolId}/ustoz`, { enabled }),
};

