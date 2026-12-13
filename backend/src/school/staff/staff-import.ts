// Xodimlarni Excel / CSV'dan import qilish — qatorlarni tekshirish (sof funksiya).
// Panel faylni o'qib, ustunlarni sarlavha bo'yicha shu tartibga keltiradi:
// [F.I.Sh., Telefon, Rol, Fan, Sinflar, Lavozim, Email]. Rol bo'sh — o'qituvchi;
// lavozim bo'sh — «{Fan} o'qituvchisi» yoki rol nomi. Direktor va psixolog
// import orqali yaratilmaydi (bittalab, forma orqali).

import { SchoolStaffRole } from '@prisma/client';
import { z } from 'zod';
import { staffFormSchema } from '../common/school-schemas';
import { msg } from '../common/school-zod';
import { normalizeClassName } from '../students/student-import';

export const STAFF_IMPORT_MAX_ROWS = 500;
export const STAFF_IMPORT_COLUMNS = 7;

export const staffImportSchema = z.object({
  rows: z
    .array(z.array(z.string().max(300, msg.tooLong)).max(STAFF_IMPORT_COLUMNS))
    .min(1, msg.required)
    .max(STAFF_IMPORT_MAX_ROWS, msg.tooLong),
  dryRun: z.boolean().default(false),
});

/** Panel namunasidagi qatorlar telefoni — to'ldirilmay qolgan namuna import qilinmaydi. */
export const EXAMPLE_PHONES: ReadonlySet<string> = new Set(['+998900000001', '+998900000002', '+998900000003', '+998900000004']);

export type StaffImportReason =
  | 'fullName'
  | 'position'
  | 'phone'
  | 'email'
  | 'role'
  | 'roleNotAllowed'
  | 'class'
  | 'classesRequired'
  | 'homeroomTaken'
  | 'duplicatePhone'
  | 'exists'
  | 'example';

export interface StaffImportSkip {
  row: number;
  reason: StaffImportReason;
  value?: string;
}

export type StaffImportData = z.output<typeof staffFormSchema>;

export interface StaffImportCandidate {
  row: number;
  data: StaffImportData;
  classNames: string[];
}

export interface StaffImportClass {
  id: string;
  name: string;
  hasHomeroom: boolean;
}

export interface StaffImportContext {
  /** Kalit — `normalizeClassName(name)`. */
  classes: ReadonlyMap<string, StaffImportClass>;
  /** Bazadagi xodimlar telefoni, `+998XXXXXXXXX`. */
  existingPhones: ReadonlySet<string>;
}

/** "901234567", "998 90…", "(90) 123-45-67" → "+998901234567"; boshqasi — faqat raqamlar. */
export function normalizeStaffPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return digits;
}

/** Taqqoslash kaliti: kichik harf, apostroflarsiz, bitta bo'shliq. */
const roleKey = (value: string) =>
  value
    .toLowerCase()
    .replace(/[ʻʼ’‘`´']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const ROLE_ALIASES: ReadonlyArray<[SchoolStaffRole | 'NOT_ALLOWED', readonly string[]]> = [
  ['TEACHER', ['', 'oqituvchi', 'fan oqituvchisi', 'ўқитувчи', 'укитувчи', 'учитель', 'преподаватель', 'teacher']],
  ['HOMEROOM', ['sinf rahbari', 'синф раҳбари', 'синф рахбари', 'классный руководитель', 'homeroom', 'homeroom teacher']],
  ['DUTY', ['navbatchi', 'навбатчи', 'дежурный', 'duty']],
  [
    'ADMIN',
    ['administrator', 'admin', 'администратор', 'админ', 'direktor orinbosari', 'orinbosar', 'директор ўринбосари', 'заместитель директора'],
  ],
  // Zavuch: to'liq nomi apostrofli / apostrofsiz bir xil kalit (`roleKey`); oddiy «direktor o'rinbosari» — ADMIN (eski fayllar).
  [
    'ACADEMIC_DEPUTY',
    [
      'zavuch',
      'завуч',
      'oquv ishlari boyicha direktor orinbosari',
      'ўқув ишлари бўйича директор ўринбосари',
      'заместитель директора по учебной работе',
      'academic deputy',
    ],
  ],
  ['NOT_ALLOWED', ['direktor', 'директор', 'director', 'psixolog', 'психолог', 'psychologist']],
];

const ROLE_BY_KEY = new Map(ROLE_ALIASES.flatMap(([role, keys]) => keys.map((k) => [k, role] as const)));

/** Rol nomi (uz lotin/kirill, ru, en) → rol; direktor/psixolog — `NOT_ALLOWED`; noma'lum — null. */
export function parseStaffRole(value: string): SchoolStaffRole | 'NOT_ALLOWED' | null {
  return ROLE_BY_KEY.get(roleKey(value)) ?? null;
}

/** "6-B, 7a; 9 A" yoki "6-B 7-A" → alohida sinf nomlari. */
export function splitClassNames(value: string): string[] {
  return value
    .split(/[,;\n]+|\s+(?=\d)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const ROLE_POSITION: Partial<Record<SchoolStaffRole, string>> = {
  TEACHER: "O'qituvchi",
  HOMEROOM: 'Sinf rahbari',
  DUTY: 'Navbatchi',
  ADMIN: 'Administrator',
  ACADEMIC_DEPUTY: "O'quv ishlari bo'yicha direktor o'rinbosari",
};

/**
 * Lavozim bo'sh bo'lsa — fan va rol yozilgan tilda: «Matematika o'qituvchisi», «Математика ўқитувчиси»,
 * «Учитель (математика)»; fan yo'q bo'lsa — rol qanday yozilgan bo'lsa shunday.
 */
function positionOf(position: string, subject: string, role: SchoolStaffRole, roleRaw: string): string {
  if (position) return position;
  if (subject && (role === 'TEACHER' || role === 'HOMEROOM')) {
    if (/[ўқғҳ]/i.test(subject)) return `${subject} ўқитувчиси`;
    if (/[а-яё]/i.test(subject)) return `Учитель (${subject.toLowerCase()})`;
    return `${subject} o'qituvchisi`;
  }
  if (roleRaw) return roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1);
  return ROLE_POSITION[role] ?? '';
}

const FIELD_REASONS: Record<string, StaffImportReason> = {
  fullName: 'fullName',
  position: 'position',
  phone: 'phone',
  email: 'email',
};

type RowResult = { skip: Omit<StaffImportSkip, 'row'> } | { ok: StaffImportCandidate };

function resolveClasses(
  names: string[],
  ctx: StaffImportContext,
): { classes: StaffImportClass[] } | { missing: string } {
  const classes: StaffImportClass[] = [];
  for (const name of names) {
    const found = ctx.classes.get(normalizeClassName(name));
    if (!found) return { missing: name };
    if (!classes.includes(found)) classes.push(found);
  }
  return { classes };
}

/** "+998901234567" → "+998 90 123 45 67" (bazadagi ko'rinish). */
const formatPhone = (p: string) =>
  /^\+998\d{9}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 6)} ${p.slice(6, 9)} ${p.slice(9, 11)} ${p.slice(11, 13)}` : p;

interface ParseState {
  /** Fayldagi qabul qilingan qatorlar telefoni. */
  phones: ReadonlySet<string>;
  /** Fayldagi qabul qilingan sinf rahbarlari sinflari. */
  homerooms: ReadonlySet<string>;
}

function parseRow(cells: string[], row: number, ctx: StaffImportContext, state: ParseState): RowResult {
  const [fullName = '', phoneRaw = '', roleRaw = '', subject = '', classesRaw = '', position = '', email = ''] = cells.map((c) =>
    c.replace(/\s+/g, ' ').trim(),
  );
  const phone = normalizeStaffPhone(phoneRaw);
  if (EXAMPLE_PHONES.has(phone)) return { skip: { reason: 'example' } };
  // Xodim allaqachon bor — boshqa xatolardan oldin aytiladi (fayl qayta yuklansa ham aniq sabab).
  if (ctx.existingPhones.has(phone)) return { skip: { reason: 'exists', value: formatPhone(phone) } };
  if (state.phones.has(phone)) return { skip: { reason: 'duplicatePhone', value: formatPhone(phone) } };
  const role = parseStaffRole(roleRaw);
  if (role === 'NOT_ALLOWED') return { skip: { reason: 'roleNotAllowed', value: roleRaw } };
  if (!role) return { skip: { reason: 'role', value: roleRaw } };

  const scoped = role === 'TEACHER' || role === 'HOMEROOM';
  const resolved = scoped ? resolveClasses(splitClassNames(classesRaw), ctx) : { classes: [] };
  if ('missing' in resolved) return { skip: { reason: 'class', value: resolved.missing } };
  if (role === 'HOMEROOM') {
    if (resolved.classes.length === 0) return { skip: { reason: 'classesRequired' } };
    const taken = resolved.classes.find((c) => c.hasHomeroom || state.homerooms.has(c.id));
    if (taken) return { skip: { reason: 'homeroomTaken', value: taken.name } };
  }

  const parsed = staffFormSchema.safeParse({
    fullName,
    position: positionOf(position, subject, role, roleRaw),
    role,
    phone,
    email,
    classIds: resolved.classes.map((c) => c.id),
    active: true,
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '');
    const reason = FIELD_REASONS[field] ?? 'fullName';
    const value = reason === 'phone' ? phoneRaw : reason === 'email' ? email : undefined;
    return { skip: value ? { reason, value } : { reason } };
  }
  return { ok: { row, data: parsed.data, classNames: resolved.classes.map((c) => c.name) } };
}

export function parseStaffImportRows(
  rows: string[][],
  ctx: StaffImportContext,
): { candidates: StaffImportCandidate[]; skipped: StaffImportSkip[] } {
  const candidates: StaffImportCandidate[] = [];
  const skipped: StaffImportSkip[] = [];
  const phones = new Set<string>();
  const homerooms = new Set<string>();
  rows.forEach((cells, i) => {
    const row = i + 1;
    if (!cells.some((c) => c.trim())) return;
    const result = parseRow(cells, row, ctx, { phones, homerooms });
    if ('skip' in result) {
      skipped.push({ row, ...result.skip });
      return;
    }
    const { data } = result.ok;
    phones.add(data.phone.replace(/\s/g, ''));
    if (data.role === 'HOMEROOM') data.classIds.forEach((id) => homerooms.add(id));
    candidates.push(result.ok);
  });
  return { candidates, skipped };
}
