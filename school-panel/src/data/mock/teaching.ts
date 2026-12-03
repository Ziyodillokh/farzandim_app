import type { IsoDate, RoleKey } from '@/data/contracts';
import { addDays } from './calendar';
import { compareClasses } from './lookups';
import type { MockTeachingAssignment, Tables } from './tables';

/**
 * Dars yuklamasi qoidalari (TZ P14, backend `teaching-assignments` va `staff/teaching-sync.ts` bilan bir xil). Bitta joyda:
 * xodim doirasi (`staff-scope.ts`), xodim formasi o'tish qoidasi (`services/staff.ts`) va «Dars yuklamasi» servisi.
 */
type Span = Pick<MockTeachingAssignment, 'startsOn' | 'endsOn'>;

/** Bekor qilingan: boshlanishidan oldin yakunlangan (`endsOn < startsOn`) — hech qachon amal qilmaydi va takror hisoblanmaydi. */
export function isTeachingCancelled(a: Span): boolean {
  return a.endsOn !== null && a.endsOn < a.startsOn;
}

/** Bugun amal qiladi: boshlangan va tugamagan (`today` — YYYY-MM-DD). Xodim doirasi faqat shundan. */
export function isTeachingActive(a: Span, today: IsoDate): boolean {
  return a.startsOn <= today && (a.endsOn === null || a.endsOn >= today);
}

/** Ochiq: bugun amal qiladi YOKI keyin boshlanadi (tugamagan, bekor qilinmagan) — «faol» ro'yxat filtri va xodim sinflari. */
export function isTeachingOpen(a: Span, today: IsoDate): boolean {
  return !isTeachingCancelled(a) && (a.endsOn === null || a.endsOn >= today);
}

/** Ikki muddat kesishadi (bekor qilinganlari hech narsa bilan kesishmaydi; `endsOn` yo'q — muddatsiz). */
export function teachingSpansOverlap(a: Span, b: Span): boolean {
  if (isTeachingCancelled(a) || isTeachingCancelled(b)) return false;
  return (b.endsOn === null || a.startsOn <= b.endsOn) && (a.endsOn === null || b.startsOn <= a.endsOn);
}

/** Guruh nomi katta-kichik harfsiz solishtiriladi; `null` — butun sinf (backend `groupKey`). */
export function sameTeachingGroup(a: string | null, b: string | null): boolean {
  return (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
}

/** Yakunlash sanasi — kecha: bugundan boshlab yuklama huquq bermaydi. */
export function teachingEndDate(today: IsoDate): IsoDate {
  return addDays(today, -1);
}

/** «Yakunlash» (backend `endingDate`): ochiq yuklama kecha bilan tugaydi; allaqachon tugagan yoki bekor qilingani o'zgarmaydi. */
export function teachingEndFor(a: Span, today: IsoDate): IsoDate | null {
  return isTeachingOpen(a, today) ? teachingEndDate(today) : a.endsOn;
}

/** Yuklama beriladigan rollar (backend `TEACHING_ROLES`). */
const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM'];

/**
 * Fan o'qituvchisining (TEACHER) xodim formasidagi sinflari = ochiq yuklamalari sinflari (yuklama — yagona manba). Sinf rahbarining
 * `classIds` i tegilmaydi (u rahbarlik bog'lanishi). `t` — `transact` qoralamasi.
 */
export function syncTeacherClassIds(t: Pick<Tables, 'staff' | 'classes' | 'teachingAssignments'>, staffId: string, today: IsoDate): void {
  const staff = t.staff.find((s) => s.id === staffId);
  if (!staff || staff.role !== 'TEACHER') return;
  const open = new Set(t.teachingAssignments.filter((a) => a.staffId === staffId && isTeachingOpen(a, today)).map((a) => a.classId));
  const classIds = t.classes.filter((c) => open.has(c.id)).sort(compareClasses).map((c) => c.id);
  if (classIds.length === staff.classIds.length && classIds.every((id, i) => staff.classIds[i] === id)) return;
  t.staff = t.staff.map((s) => (s.id === staffId ? { ...s, classIds } : s));
}

export type TeachingSyncInput = {
  staffId: string;
  /** Oldingi rol; yangi xodim — `null`. */
  previousRole: RoleKey | null;
  role: RoleKey;
  /** Formadagi (normallashtirilgan) sinflar. */
  classIds: readonly string[];
  /** Yuklamani yaratgan xodim. */
  actorStaffId: string;
};

/**
 * O'tish davri (backend `syncTeachingAssignments`): xodim formasi / importidagi `classIds` fan o'qituvchisi (TEACHER) uchun ochiq
 * dars yuklamasiga aylanadi. Ochiq yuklamasi yo'q sinf — fan belgilanmagan yangi yuklama; ro'yxatdan chiqqan sinf — shu sinfdagi
 * ochiq yuklamalar kecha bilan tugaydi; rol TEACHER'dan boshqasiga o'tsa — barcha ochiq yuklamalar tugaydi. Forma sinflari yuklama
 * servisi bilan bir xil saqlanadi (`syncTeacherClassIds`) — saqlash «Dars yuklamasi» sahifasidagi yuklamani o'chirmaydi.
 * `t` — `transact` qoralamasi (jadval yangi massiv bilan almashtiriladi).
 */
export function syncTeachingAssignments(
  t: Pick<Tables, 'teachingAssignments'>,
  input: TeachingSyncInput,
  today: IsoDate,
  now: string,
  newId: () => string,
): void {
  if (input.role !== 'TEACHER' && input.previousRole !== 'TEACHER') return;
  // TEACHER → HOMEROOM: yuklamalar qoladi (sinf rahbari ham dars beradi); boshqa rol — hammasi tugaydi.
  if (input.role !== 'TEACHER' && TEACHING_ROLES.includes(input.role)) return;
  const canTeach = TEACHING_ROLES.includes(input.role);
  const wanted = new Set(canTeach ? input.classIds : []);
  const open = t.teachingAssignments.filter((a) => a.staffId === input.staffId && isTeachingOpen(a, today));
  // Formadan chiqqan sinf — faqat forma yaratgan (fan belgilanmagan) yuklama tugaydi; «Dars yuklamasi» sahifasidagi fanli
  // yuklamani eskirgan forma o'chira olmaydi. Rol o'qituvchilikdan chiqsa — barchasi.
  const ended = new Set(open.filter((a) => (canTeach ? a.subject === null && !wanted.has(a.classId) : true)).map((a) => a.id));
  const endsOn = teachingEndDate(today);
  const covered = new Set(open.map((a) => a.classId));
  const added: MockTeachingAssignment[] = [...wanted]
    .filter((classId) => !covered.has(classId))
    .map((classId) => ({
      id: newId(),
      staffId: input.staffId,
      classId,
      subject: null,
      groupName: null,
      startsOn: today,
      endsOn: null,
      createdAt: now,
      createdById: input.actorStaffId,
    }));
  if (ended.size === 0 && added.length === 0) return;
  t.teachingAssignments = [...t.teachingAssignments.map((a) => (ended.has(a.id) ? { ...a, endsOn } : a)), ...added];
}
