import type { SchoolClass, Staff, SubjectKey } from '@/data/contracts';
import type { MockTeachingAssignment } from '../tables';
import { FIXED_STAFF } from './people';

/** Lavozim matnidagi fan → fan kaliti. Tartib muhim: «Ona tili va adabiyot» — ona tili. */
const POSITION_SUBJECTS: ReadonlyArray<readonly [string, SubjectKey]> = [
  ['matematika', 'MATH'],
  ['ingliz tili', 'ENGLISH'],
  ['ona tili', 'NATIVE'],
  ['adabiyot', 'LITERATURE'],
  ['fizika', 'PHYSICS'],
  ['kimyo', 'CHEMISTRY'],
  ['biologiya', 'BIOLOGY'],
  ['geografiya', 'GEOGRAPHY'],
  ['tarix', 'HISTORY'],
  ['informatika', 'INFORMATICS'],
  ['rus tili', 'RUSSIAN'],
  ['jismoniy tarbiya', 'PHYSICAL_EDUCATION'],
  ["boshlang'ich", 'PRIMARY'],
];

/** Lavozimdan fan (masalan «Matematika o'qituvchisi» → MATH); topilmasa — `null` (fan belgilanmagan). */
export function subjectFromPosition(position: string): SubjectKey | null {
  const text = position.toLowerCase().replace(/[ʻʼ‘’`]/g, "'");
  return POSITION_SUBJECTS.find(([word]) => text.includes(word))?.[1] ?? null;
}

/** Demo: 7-A rahbari (Rasulova Malika, matematika) 7-B da ham dars beradi — boshqa sinfda dars beradigan sinf rahbari. */
const DEMO_EXTRA: ReadonlyArray<{ staffId: string; classId: string; subject: SubjectKey }> = [
  { staffId: FIXED_STAFF.homeroom7a, classId: 'cls-7b', subject: 'MATH' },
];

const rowId = (staffId: string, classId: string) => `ta-${staffId}-${classId}`;

/**
 * Dars yuklamasi seed'i (backend backfill kabi): har fan o'qituvchisining (TEACHER) sinflari va har sinf rahbarining
 * rahbar BO'LMAGAN sinflari — lavozimdan aniqlangan fan bilan yuklama. Boshlanish — o'quv yili boshi. RNG ishlatilmaydi.
 */
export function buildTeachingAssignments(
  staff: readonly Pick<Staff, 'id' | 'role' | 'position' | 'classIds'>[],
  classes: readonly Pick<SchoolClass, 'id' | 'homeroomStaffId'>[],
  startsOn: string,
): MockTeachingAssignment[] {
  const classIds = new Set(classes.map((c) => c.id));
  const homeroomOf = new Map(classes.map((c) => [c.id, c.homeroomStaffId]));
  const row = (staffId: string, classId: string, subject: SubjectKey | null): MockTeachingAssignment => ({
    id: rowId(staffId, classId),
    staffId,
    classId,
    subject,
    groupName: null,
    startsOn,
    endsOn: null,
    createdAt: `${startsOn}T08:00:00`,
    createdById: null,
  });

  const derived = staff
    .filter((s) => s.role === 'TEACHER' || s.role === 'HOMEROOM')
    .flatMap((s) =>
      [...new Set(s.classIds)]
        .filter((id) => classIds.has(id) && homeroomOf.get(id) !== s.id)
        .map((id) => row(s.id, id, subjectFromPosition(s.position))),
    );
  const taken = new Set(derived.map((r) => r.id));
  const extra = DEMO_EXTRA.filter((e) => classIds.has(e.classId) && staff.some((s) => s.id === e.staffId))
    .filter((e) => !taken.has(rowId(e.staffId, e.classId)))
    .map((e) => row(e.staffId, e.classId, e.subject));
  return [...derived, ...extra];
}

/** Demo fan o'qituvchisiga beriladigan sinflar soni: boshlang'ich — bitta sinf, qolganlar — uchta (yuqori sinflar). */
const PRIMARY_LOAD = 1;
const SUBJECT_LOAD = 3;

/**
 * Demo: sinfsiz fan o'qituvchilariga (TEACHER) lavozimiga mos sinflar — boshlang'ich (1–4) yoki yuqori (5–11) sinflar
 * orasidan teng taqsimlab, RNG'siz (har yangi demo bir xil). Formadagi sinflar (`classIds`) shu bo'ladi — dars yuklamasi
 * ham shundan quriladi (`buildTeachingAssignments`). Sinfi bor xodimga tegilmaydi.
 */
export function withDemoTeachingLoad<T extends Pick<Staff, 'id' | 'role' | 'position' | 'classIds'>>(
  staff: readonly T[],
  classes: readonly Pick<SchoolClass, 'id' | 'grade' | 'letter'>[],
): T[] {
  const ordered = [...classes].sort((a, b) => a.grade - b.grade || a.letter.localeCompare(b.letter));
  const pools = { primary: ordered.filter((c) => c.grade <= 4), upper: ordered.filter((c) => c.grade >= 5) };
  const cursor = { primary: 0, upper: 0 };
  return staff.map((s) => {
    if (s.role !== 'TEACHER' || s.classIds.length > 0) return s;
    const band = subjectFromPosition(s.position) === 'PRIMARY' ? 'primary' : 'upper';
    const pool = pools[band];
    if (pool.length === 0) return s;
    const count = Math.min(band === 'primary' ? PRIMARY_LOAD : SUBJECT_LOAD, pool.length);
    const start = cursor[band];
    cursor[band] += count;
    return { ...s, classIds: Array.from({ length: count }, (_, k) => pool[(start + k) % pool.length]!.id) };
  });
}
