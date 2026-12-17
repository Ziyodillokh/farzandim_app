import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  BookUser,
  Brain,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileCheck2,
  HeartHandshake,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  MessageCircleMore,
  MessageSquareHeart,
  MessagesSquare,
  type LucideIcon,
  QrCode,
  Receipt,
  Router,
  ScrollText,
  Settings,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Sprout,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  GraduationCap,
  Radio,
  ListChecks,
  SlidersHorizontal,
  Clock3,
} from 'lucide-react';

import type { TKey } from '@/i18n';
import type { Permission } from './permissions';

/**
 * Marshrutlar manifesti — YAGONA manba: menyu, sahifa himoyasi (RouteGuard),
 * global qidiruvdagi "Sahifalar" va rol bo'yicha bosh sahifa shundan olinadi.
 * `path` — basePath'siz, oxirida `/` siz.
 */
export type NavGroup = 'main' | 'school' | 'communication' | 'wellbeing' | 'admin';

export type RouteDef = {
  path: string;
  perm: Permission;
  titleKey: TKey;
  icon: LucideIcon;
  group?: NavGroup;
  /** Menyuda ota bo'lim ostida ko'rsatiladi. */
  parent?: string;
  /** Menyuda ko'rsatilmaydi (tafsilot sahifalari). */
  hidden?: boolean;
  /** Yangi tabda ochiladi (kiosk). */
  external?: boolean;
  /** Menyuda hisoblagich nishoni (masalan, ochiq so'rovlar soni). */
  badge?: 'linkRequests' | 'parentInbox';
  /** Shu ruxsat bo'lsa yuqori darajadagi element yashiriladi (u ota bo'lim ichida ko'rinadi). */
  unless?: Permission;
};

export const ROUTES: readonly RouteDef[] = [
  { path: '/dashboard', perm: 'dashboard.view', titleKey: 'nav.dashboard', icon: LayoutDashboard, group: 'main' },

  { path: '/care', perm: 'care.aggregate', titleKey: 'nav.care', icon: HeartHandshake, group: 'wellbeing' },
  { path: '/care', perm: 'care.aggregate', titleKey: 'nav.careOverview', icon: BarChart3, parent: '/care' },
  { path: '/care/requests', perm: 'care.individual', titleKey: 'nav.careRequests', icon: MessageSquareHeart, parent: '/care' },
  { path: '/care/requests/view', perm: 'care.individual', titleKey: 'nav.careRequests', icon: MessageSquareHeart, hidden: true },
  { path: '/care/surveys', perm: 'care.surveys', titleKey: 'nav.careSurveys', icon: ListChecks, parent: '/care' },
  { path: '/care/settings', perm: 'care.aggregate', titleKey: 'nav.careSettings', icon: SlidersHorizontal, parent: '/care' },
  { path: '/assessments', perm: 'assessments.manage', titleKey: 'nav.assessments', icon: Brain, group: 'wellbeing' },
  { path: '/assessments/view', perm: 'assessments.manage', titleKey: 'nav.assessments', icon: Brain, hidden: true },
  { path: '/development', perm: 'development.view', titleKey: 'nav.development', icon: Sprout, group: 'wellbeing' },
  { path: '/learning', perm: 'learning.view', titleKey: 'nav.learning', icon: BookOpen, group: 'wellbeing' },

  { path: '/reminders', perm: 'reminders.manage', titleKey: 'nav.reminders', icon: Bell, group: 'communication' },
  { path: '/reminders', perm: 'reminders.manage', titleKey: 'nav.reminders', icon: Bell, parent: '/reminders' },
  { path: '/reminders/payments', perm: 'payments.view', titleKey: 'nav.payments', icon: Wallet, parent: '/reminders' },
  // Sinf rahbari: Smart Reminder bo'limisiz — o'z sinfi to'lovlari alohida menyu bandi (faqat ko'rish).
  { path: '/reminders/payments', perm: 'payments.view', titleKey: 'nav.payments', icon: Wallet, group: 'communication', unless: 'reminders.manage' },
  { path: '/reminders/verifications', perm: 'payments.manage', titleKey: 'nav.verifications', icon: Receipt, parent: '/reminders' },
  // Buxgalter: Smart Reminder bo'limisiz — tekshiruv so'rovlari ham alohida menyu bandi.
  { path: '/reminders/verifications', perm: 'payments.manage', titleKey: 'nav.verifications', icon: Receipt, group: 'communication', unless: 'reminders.manage' },
  { path: '/inbox', perm: 'inbox.parents', titleKey: 'nav.inbox', icon: MessageCircleMore, group: 'communication', badge: 'parentInbox' },
  { path: '/messages', perm: 'messages.view', titleKey: 'nav.messages', icon: MessagesSquare, group: 'communication' },
  { path: '/messages/new', perm: 'messages.view', titleKey: 'nav.messages', icon: MessagesSquare, hidden: true },

  { path: '/attendance', perm: 'attendance.view', titleKey: 'nav.attendance', icon: ClipboardCheck, group: 'school' },
  { path: '/attendance', perm: 'attendance.view', titleKey: 'nav.attendanceBoard', icon: ClipboardCheck, parent: '/attendance' },
  { path: '/attendance/feed', perm: 'attendance.view', titleKey: 'nav.attendanceFeed', icon: Radio, parent: '/attendance' },
  { path: '/attendance/early-exit', perm: 'attendance.view', titleKey: 'nav.attendanceEarlyExit', icon: LogOut, parent: '/attendance' },
  { path: '/attendance/corrections', perm: 'attendance.correct', titleKey: 'nav.attendanceCorrections', icon: History, parent: '/attendance' },
  { path: '/attendance/reports', perm: 'attendance.history', titleKey: 'nav.attendanceReports', icon: BarChart3, parent: '/attendance' },
  { path: '/attendance/class', perm: 'attendance.view', titleKey: 'nav.attendanceBoard', icon: ClipboardCheck, hidden: true },
  { path: '/kiosk', perm: 'attendance.kiosk', titleKey: 'nav.kiosk', icon: QrCode, group: 'school', external: true },

  { path: '/school-mode', perm: 'schoolMode.view', titleKey: 'nav.schoolMode', icon: Smartphone, group: 'school' },
  { path: '/school-mode', perm: 'schoolMode.view', titleKey: 'nav.schoolModeLive', icon: Activity, parent: '/school-mode' },
  { path: '/school-mode/schedule', perm: 'schoolMode.view', titleKey: 'nav.schoolModeSchedule', icon: CalendarClock, parent: '/school-mode' },
  { path: '/school-mode/policies', perm: 'schoolMode.view', titleKey: 'nav.schoolModePolicies', icon: ShieldCheck, parent: '/school-mode' },
  { path: '/school-mode/exceptions', perm: 'schoolMode.view', titleKey: 'nav.schoolModeExceptions', icon: ShieldOff, parent: '/school-mode' },
  { path: '/school-mode/holidays', perm: 'schoolMode.view', titleKey: 'nav.schoolModeHolidays', icon: CalendarOff, parent: '/school-mode' },

  { path: '/timetable', perm: 'classes.view', titleKey: 'nav.timetable', icon: CalendarDays, group: 'school' },
  // Dars yuklamasi (TZ P14): kim qaysi sinfda qaysi fandan dars beradi — faqat direktor va administrator.
  { path: '/teaching', perm: 'teaching.manage', titleKey: 'nav.teaching', icon: BookUser, group: 'school' },

  { path: '/classes', perm: 'classes.view', titleKey: 'nav.classes', icon: GraduationCap, group: 'school' },
  { path: '/classes/view', perm: 'classes.view', titleKey: 'nav.classes', icon: GraduationCap, hidden: true },
  { path: '/students', perm: 'students.view', titleKey: 'nav.students', icon: Users, group: 'school' },
  { path: '/students/view', perm: 'students.view', titleKey: 'nav.students', icon: Users, hidden: true },
  { path: '/students/link-requests', perm: 'guardians.link', titleKey: 'nav.linkRequests', icon: Link2, group: 'school', badge: 'linkRequests' },
  { path: '/parents', perm: 'guardians.link', titleKey: 'nav.parents', icon: UsersRound, group: 'school' },
  { path: '/parents/print', perm: 'guardians.link', titleKey: 'nav.parents', icon: UsersRound, hidden: true },
  { path: '/cards', perm: 'students.view', titleKey: 'nav.cards', icon: CreditCard, group: 'school' },
  // «Parvoz Gate»: karta o'qigichlar ulangan doim yoniq qurilmalar — faqat direktor va administrator.
  { path: '/gates', perm: 'gates.manage', titleKey: 'nav.gates', icon: Router, group: 'school' },

  { path: '/reports', perm: 'reports.view', titleKey: 'nav.reports', icon: FileCheck2, group: 'admin' },
  { path: '/reports/print', perm: 'reports.view', titleKey: 'nav.reports', icon: ClipboardList, hidden: true },
  { path: '/staff', perm: 'staff.view', titleKey: 'nav.staff', icon: UserCog, group: 'admin' },
  { path: '/staff-attendance', perm: 'staffTime.view', titleKey: 'nav.staffAttendance', icon: Clock3, group: 'admin' },
  { path: '/audit', perm: 'audit.view', titleKey: 'nav.audit', icon: ScrollText, group: 'admin' },
  { path: '/settings', perm: 'settings.manage', titleKey: 'nav.settings', icon: Settings, group: 'admin' },
];

/** Tartib: Asosiy → Rivojlanish va g'amxo'rlik → Aloqa → Maktab → Boshqaruv. */
export const NAV_GROUP_ORDER: readonly NavGroup[] = ['main', 'wellbeing', 'communication', 'school', 'admin'];

/** Joriy yo'l uchun eng aniq mos keladigan marshrut (ruxsat tekshiruvi uchun). */
export function findRoute(path: string): RouteDef | undefined {
  const normalized = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  // Eng uzun mos yo'l: ichki sahifa (masalan /attendance/corrections) o'z ruxsati bilan tekshiriladi.
  return ROUTES.filter((r) => normalized === r.path || normalized.startsWith(`${r.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
}

/** Ikonkasiz qisqa nusxa (testlar uchun). */
export const ROUTE_PATHS = ROUTES.map((r) => r.path);
