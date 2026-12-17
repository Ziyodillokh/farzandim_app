import { assignAllPortraits } from '@/lib/staff-avatar';
import { PREF_PREFIX } from '@/lib/prefs';
import type { AccessTables } from './access-tables';
import { toIsoDate } from './calendar';
import { clockNow } from './clock';
import { buildPsychSeed } from './psych/seed';
import { generateSeed } from './seed';
import { buildCareSettings } from './seed/care';
import { buildAccountant, buildDemoTeacher, buildDeputyPsychologist, buildZavuch } from './seed/people';
import { buildActivity, CLOSED_WEEKS } from './seed/learning';
import { buildSubmissions, buildWrittenAssignments } from './seed/homework';
import { buildAccess } from './seed/access';
import { buildParentThreads, seededEscalatedAt } from './seed/parent-threads';
import { buildCards } from './seed/cards';
import { buildGateDevices } from './seed/gates';
import { buildStaffCards } from './seed/staff-cards';
import { DEFAULT_STAFF_LEAD_MINUTES } from './staff-time';
import { buildNotifications } from './seed/notifications';
import { buildTeachingAssignments } from './seed/teaching';
import { buildTimetables } from './seed/timetable';
import type { DbSnapshot, Tables } from './tables';

/**
 * MockDb — bitta localStorage kaliti, versiyalangan sxema.
 *
 * Har o'zgarish (`transact`) AVVAL xotiradagi eng yangi holatni o'qiydi, keyin
 * yozadi — kiosk va panel ikki tabda ochiq bo'lsa ham bir-birini o'chirmaydi.
 * Boshqa tab yozganda `storage` hodisasi keladi → obunachilar (React Query)
 * ma'lumotni yangilaydi.
 */
export const SCHEMA_VERSION = 1;
export const SEED = 20261012;
const STORAGE_KEY = `${PREF_PREFIX}db:v${SCHEMA_VERSION}`;
const MAX_AUDIT = 1500;

type Listener = () => void;

let snapshot: DbSnapshot | null = null;
let memoryOnly = false;
const listeners = new Set<Listener>();
let storageWarning: (() => void) | null = null;

function hasStorage(): boolean {
  return typeof window !== 'undefined' && !memoryOnly;
}

function readRaw(): DbSnapshot | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DbSnapshot;
    return parsed.schemaVersion === SCHEMA_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

/** O'qish + yumshoq migratsiyalar (har `transact` da chaqiriladi — qadamlar arzon va idempotent). */
function readStored(): DbSnapshot | null {
  const raw = readRaw();
  return raw ? migrate(raw) : null;
}

/**
 * Yumshoq migratsiyalar: yangi jadval qo'shilganda eski foydalanuvchi ma'lumoti
 * o'chmaydi. Har qadam o'zgarish bo'lmasa AYNAN o'sha obyektni qaytaradi.
 */
type Migration = (db: DbSnapshot) => DbSnapshot;

/** Portretlar qo'shilishidan oldingi bazaga portret beriladi. */
function withPortraits(db: DbSnapshot): DbSnapshot {
  if (db.tables.staff.every((s) => s.portrait)) return db;
  return { ...db, tables: { ...db.tables, staff: assignAllPortraits(db.tables.staff) } };
}

/** Psixologik testlar jadvallari (saqlangan sinf va o'quvchilardan). */
function withAssessments(db: DbSnapshot): DbSnapshot {
  if (db.tables.psychHistory) return db;
  return { ...db, tables: { ...db.tables, ...buildPsychSeed(db.tables, db.baseDate, db.seed) } };
}

/** Bildirishnomalar va o'quvchi eslatmalari. */
function withStaffTables(db: DbSnapshot): DbSnapshot {
  if (db.tables.notifications && db.tables.studentNotes) return db;
  return {
    ...db,
    tables: {
      ...db.tables,
      notifications: db.tables.notifications ?? buildNotifications(db.tables.careRequests),
      studentNotes: db.tables.studentNotes ?? [],
    },
  };
}

/** Growth faolligi: 6 yakunlangan hafta + davom etayotgan hafta (avvalgi saqlangan bazada 6 hafta edi). */
function withActivityWeeks(db: DbSnapshot): DbSnapshot {
  if (new Set(db.tables.activity.map((a) => a.weekStart)).size > CLOSED_WEEKS) return db;
  const sizes = new Map<string, number>();
  for (const s of db.tables.students) sizes.set(s.classId, (sizes.get(s.classId) ?? 0) + 1);
  return { ...db, tables: { ...db.tables, activity: buildActivity(db.tables.classes, sizes, db.baseDate) } };
}

/** Dars jadvali: avval saqlangan bazada sinflar uchun demo jadval yaratiladi. */
function withTimetables(db: DbSnapshot): DbSnapshot {
  if (db.tables.timetables) return db;
  return { ...db, tables: { ...db.tables, timetables: buildTimetables(db.tables.classes, db.tables.shifts) } };
}

/** Yozma vazifalar: demo vazifalar (yo'q bo'lsa) va o'quvchilar ishlari jadvali. */
function withHomework(db: DbSnapshot): DbSnapshot {
  if (db.tables.submissions) return db;
  const known = new Set(db.tables.assignments.map((a) => a.id));
  const assignments = [...db.tables.assignments, ...buildWrittenAssignments(db.baseDate).filter((a) => !known.has(a.id))];
  return { ...db, tables: { ...db.tables, assignments, submissions: buildSubmissions(assignments, db.tables.students, db.baseDate) } };
}

/**
 * Bola ovozi sozlamalari: avval saqlangan bazada demo sozlamalar va ikkinchi psixolog (o'rinbosar) qo'shiladi.
 * Foydalanuvchi sozlamani o'zi saqlagan bo'lsa (`careSettings !== undefined`) tegilmaydi.
 */
function withCareSettings(db: DbSnapshot): DbSnapshot {
  if (db.tables.careSettings !== undefined) return db;
  const deputy = buildDeputyPsychologist();
  const staff = db.tables.staff.some((s) => s.id === deputy.id) ? db.tables.staff : assignAllPortraits([...db.tables.staff, deputy]);
  return { ...db, tables: { ...db.tables, staff, careSettings: buildCareSettings(db.baseDate) } };
}

/**
 * Bola ↔ psixolog yozishmasi: avval saqlangan murojaatlarga bolaning birinchi xabari (id `initial`) va
 * holat vaqtlari qo'shiladi. Holati NEW bo'lmagan murojaat «ochilgan» deb hisoblanadi (xodim uni allaqachon ko'rgan).
 */
function withCareThread(db: DbSnapshot): DbSnapshot {
  if (db.tables.careRequests.every((r) => Array.isArray(r.messages))) return db;
  const careRequests = db.tables.careRequests.map((r) => {
    if (Array.isArray(r.messages)) return r;
    const seen = r.status !== 'NEW';
    const opened = seen ? (r.notes[0]?.at ?? r.createdAt) : null;
    return {
      ...r,
      messages: [{ id: 'initial', author: 'CHILD' as const, staffId: null, text: r.message, createdAt: r.createdAt, readByStaffAt: opened }],
      assignedStaffId: db.tables.careSettings?.psychologistStaffId ?? null,
      openedAt: opened,
      openedByStaffId: null,
      repliedAt: null,
      resolvedAt: r.status === 'RESOLVED' ? (r.notes.at(-1)?.at ?? r.createdAt) : null,
      escalatedAt: null,
      lastMessageAt: r.createdAt,
    };
  });
  return { ...db, tables: { ...db.tables, careRequests } };
}

/**
 * Dars yuklamasi (TZ P14): avval saqlangan bazada backend backfill kabi — xodim sinflari (`classIds`) MINUS rahbarlik sinflari,
 * fan lavozimdan; demo 7-A rahbarining 7-B dagi matematikasi. Boshlanish — o'quv yili boshi. `withAccess` dan oldin (doira kerak).
 */
function withTeachingAssignments(db: DbSnapshot): DbSnapshot {
  if (db.tables.teachingAssignments) return db;
  const startsOn = db.tables.school.quarters[0]?.start ?? db.baseDate;
  return { ...db, tables: { ...db.tables, teachingAssignments: buildTeachingAssignments(db.tables.staff, db.tables.classes, startsOn) } };
}

/** Kirish bildirishnomalari turlari (qayta qurishda eskilari almashtiriladi). */
const ACCESS_NOTIFICATION_KINDS: ReadonlySet<string> = new Set(['CHILD_RECOVERY_REQUEST', 'LINK_REVIEW', 'LINK_CORRECTION']);

/**
 * Jadvallar joriy shaklda: ulanish so'rovlarida `childName` / `parentLinked`, kodlarda `studentConfirmedAt` (K2 kontraktiga moslangan
 * shakl). Eski shakldagi (kontrakt aniq bo'lmasdan oldingi) demo baza qayta quriladi.
 */
function isCurrentAccess(access: AccessTables): boolean {
  return (
    access.linkRequests.every((r) => typeof r.childName === 'string' && typeof r.parentLinked === 'boolean') &&
    access.inviteCodes.every((i) => i.studentConfirmedAt !== undefined)
  );
}

/**
 * Kirish (5-bosqich): avval saqlangan bazada ulanish, kirish ma'lumotlari, kodlar va so'rovlar jadvallari (demo ma'lumot bilan)
 * hamda ularga mos xodim bildirishnomalari qo'shiladi. Eski shakldagi jadvallar va ularning bildirishnomalari qayta quriladi.
 */
function withAccess(db: DbSnapshot): DbSnapshot {
  if (db.tables.access && isCurrentAccess(db.tables.access)) return db;
  const { access, notifications } = buildAccess({
    students: db.tables.students,
    guardians: db.tables.guardians,
    classes: db.tables.classes,
    staff: db.tables.staff,
    teachingAssignments: db.tables.teachingAssignments,
    baseIso: db.baseDate,
    seed: db.seed,
  });
  const current = (db.tables.notifications ?? []).filter((n) => !ACCESS_NOTIFICATION_KINDS.has(n.kind));
  return { ...db, tables: { ...db.tables, access, notifications: [...current, ...notifications] } };
}

/** NFC kartalar: avval saqlangan bazada har o'quvchiga demo karta. */
function withCards(db: DbSnapshot): DbSnapshot {
  if (db.tables.cards) return db;
  return { ...db, tables: { ...db.tables, cards: buildCards(db.tables.students), cardTaps: [] } };
}

/** Karta partiyasi: avval saqlangan bazada bo'sh navbat. */
function withCardReservations(db: DbSnapshot): DbSnapshot {
  if (db.tables.cardReservations) return db;
  return { ...db, tables: { ...db.tables, cardReservations: [] } };
}

/** Ota-onalar xabarlari: avval saqlangan bazada demo yozishmalar yaratiladi. */
function withParentThreads(db: DbSnapshot): DbSnapshot {
  if (db.tables.parentThreads) return db;
  const parentThreads = buildParentThreads({ students: db.tables.students, guardians: db.tables.guardians, baseIso: db.baseDate });
  return { ...db, tables: { ...db.tables, parentThreads } };
}

/**
 * «Rahbariyatga bildirish» (TZ U16): avval saqlangan bazadagi suhbatlarga `escalatedAt` — seed ssenariysidagi ikkitasi
 * bildirilgan (demo direktor ham ko'radi), qolganlari `null`. Maydon bor bo'lsa (yangi baza yoki bajarilgan) — tegilmaydi.
 */
function withEscalations(db: DbSnapshot): DbSnapshot {
  const threads = db.tables.parentThreads;
  if (threads.length === 0 || threads.some((t) => t.escalatedAt !== undefined)) return db;
  const parentThreads = threads.map((t) => ({ ...t, escalatedAt: seededEscalatedAt(t, db.baseDate) }));
  return { ...db, tables: { ...db.tables, parentThreads } };
}

/** Buxgalter (demo hisob `buxgalter`): avval saqlangan bazaga qo'shiladi — aks holda demo kirish xodimsiz qolardi. */
function withAccountant(db: DbSnapshot): DbSnapshot {
  const accountant = buildAccountant();
  if (db.tables.staff.some((s) => s.id === accountant.id)) return db;
  return { ...db, tables: { ...db.tables, staff: assignAllPortraits([...db.tables.staff, accountant]) } };
}

/**
 * Fan o'qituvchisi (demo hisob `ustoz`, TZ P08): avval saqlangan bazaga xodim va uning dars yuklamasi (sinflaridan, fan
 * lavozimdan) qo'shiladi — aks holda demo kirish xodimsiz qolardi. `withTeachingAssignments` dan keyin.
 */
function withDemoTeacher(db: DbSnapshot): DbSnapshot {
  const teacher = buildDemoTeacher();
  if (db.tables.staff.some((s) => s.id === teacher.id)) return db;
  const classIds = new Set(db.tables.classes.map((c) => c.id));
  const placed = { ...teacher, classIds: teacher.classIds.filter((id) => classIds.has(id)) };
  const startsOn = db.tables.school.quarters[0]?.start ?? db.baseDate;
  const rows = buildTeachingAssignments([placed], db.tables.classes, startsOn);
  return {
    ...db,
    tables: {
      ...db.tables,
      staff: assignAllPortraits([...db.tables.staff, placed]),
      teachingAssignments: [...(db.tables.teachingAssignments ?? []), ...rows],
    },
  };
}

/**
 * Xodimlar davomati: avval saqlangan bazaga xodim kartalari, bo'sh ish kunlari jadvali va maktabga
 * «smena boshidan necha daqiqa oldin» sozlamasi (standart 15). Buxgalterdan keyin — u ham kartali.
 */
function withStaffTime(db: DbSnapshot): DbSnapshot {
  if (db.tables.staffCards) return db;
  const school = { ...db.tables.school, staffArrivalLeadMinutes: db.tables.school.staffArrivalLeadMinutes ?? DEFAULT_STAFF_LEAD_MINUTES };
  return { ...db, tables: { ...db.tables, school, staffCards: buildStaffCards(db.tables.staff), staffDays: [] } };
}

/**
 * Zavuch (demo hisob `zavuch`): avval saqlangan bazaga qo'shiladi — aks holda demo kirish xodimsiz qolardi. Xodim
 * kartalari allaqachon bo'lsa (`withStaffTime` dan keyin) — yangi bazadagi kabi unga ham karta (raqami band bo'lmasa).
 */
function withZavuch(db: DbSnapshot): DbSnapshot {
  const zavuch = buildZavuch();
  if (db.tables.staff.some((s) => s.id === zavuch.id)) return db;
  const staff = assignAllPortraits([...db.tables.staff, zavuch]);
  const cards = db.tables.staffCards;
  if (!cards) return { ...db, tables: { ...db.tables, staff } };
  const taken = new Set(cards.map((c) => c.number));
  const card = buildStaffCards([zavuch], cards.length).find((c) => !taken.has(c.number));
  return { ...db, tables: { ...db.tables, staff, staffCards: card ? [...cards, card] : cards } };
}

/** Kamera bayrog'i qo'shilishidan oldingi siyosatlar — o'chiq (serverdagi standart bilan bir xil). */
function withCameraPolicy(db: DbSnapshot): DbSnapshot {
  if (db.tables.policies.every((p) => typeof p.blockCamera === 'boolean')) return db;
  const policies = db.tables.policies.map((p) => (typeof p.blockCamera === 'boolean' ? p : { ...p, blockCamera: false }));
  return { ...db, tables: { ...db.tables, policies } };
}

/** «Parvoz Gate» qurilmalari: avval saqlangan bazaga demo «Asosiy kirish» qurilmasi. */
function withGateDevices(db: DbSnapshot): DbSnapshot {
  if (db.tables.gateDevices) return db;
  return { ...db, tables: { ...db.tables, gateDevices: buildGateDevices(db.tables.staff, db.baseDate) } };
}

const MIGRATIONS: readonly Migration[] = [
  withPortraits,
  withAssessments,
  withStaffTables,
  withActivityWeeks,
  withTimetables,
  withHomework,
  withCareSettings,
  withCareThread,
  withTeachingAssignments,
  withAccess,
  withParentThreads,
  withEscalations,
  withCards,
  withCardReservations,
  withAccountant,
  withDemoTeacher,
  withStaffTime,
  withCameraPolicy,
  withZavuch,
  withGateDevices,
];

export function migrate(db: DbSnapshot): DbSnapshot {
  return MIGRATIONS.reduce((current, step) => step(current), db);
}

function persist(next: DbSnapshot): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    memoryOnly = true;
    storageWarning?.();
  }
}

/** Yangi demo baza — demo soati kuniga bog'langan (ssenariy kechqurun ham "bugun" ertalab). */
export function createFreshSnapshot(anchor: Date = clockNow()): DbSnapshot {
  return {
    schemaVersion: SCHEMA_VERSION,
    seed: SEED,
    generatedAt: new Date().toISOString(),
    baseDate: toIsoDate(anchor),
    tables: generateSeed(SEED, anchor),
  };
}

function createFresh(): DbSnapshot {
  return createFreshSnapshot();
}

/** Joriy holat (birinchi chaqiruvda yuklanadi yoki yaratiladi). */
export function getDb(): DbSnapshot {
  if (snapshot) return snapshot;
  const raw = readRaw();
  if (raw) {
    snapshot = migrate(raw);
    if (snapshot !== raw) persist(snapshot);
  } else {
    snapshot = createFresh();
    persist(snapshot);
  }
  return snapshot;
}

export function getTables(): Tables {
  return getDb().tables;
}

function trimAudit(tables: Tables): void {
  if (tables.audit.length > MAX_AUDIT) tables.audit.splice(0, tables.audit.length - MAX_AUDIT);
}

/**
 * O'zgarish: `fn` jadvallarning NUSXASI ustida ishlaydi (asl holat o'zgarmaydi),
 * natija saqlanadi va obunachilar xabardor qilinadi.
 */
export function transact<R>(fn: (tables: Tables) => R): R {
  const latest = readStored() ?? getDb();
  const draft: DbSnapshot = { ...latest, tables: structuredClone(latest.tables) };
  const result = fn(draft.tables);
  trimAudit(draft.tables);
  snapshot = draft;
  persist(draft);
  emit();
  return result;
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(): void {
  for (const listener of listeners) listener();
}

/** Boshqa tab yozganini kuzatish (bir marta ulanadi). */
let crossTabBound = false;
export function bindCrossTabSync(): void {
  if (crossTabBound || typeof window === 'undefined') return;
  crossTabBound = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const stored = readStored();
    if (stored) {
      snapshot = stored;
      emit();
    }
  });
}

export function onStorageFull(handler: () => void): void {
  storageWarning = handler;
}

/** Demo ma'lumotlarni boshlang'ich holatga qaytarish. */
export function resetDb(): DbSnapshot {
  snapshot = createFresh();
  memoryOnly = false;
  persist(snapshot);
  emit();
  return snapshot;
}

/** Faqat testlar uchun — xotiradagi holatni tozalash. */
export function __resetForTests(next?: DbSnapshot): void {
  snapshot = next ?? null;
}
