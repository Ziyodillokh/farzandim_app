import type { Id, IsoDate, IsoDateTime } from './common';
import type { RoleKey } from './people';

/**
 * Dars yuklamasi beriladigan (va jadval katagiga bog'lanadigan) rollar — backend `TEACHING_ROLES` bilan bir xil: fan
 * o'qituvchisi, sinf rahbari va zavuch (ko'pincha dars ham beradi).
 */
export const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM', 'ACADEMIC_DEPUTY'];

/**
 * Maktab fanlari lug'ati (TZ P15, backend `SchoolSubjectKey`) — dars yuklamasi, jadval va topshiriqlar uchun yagona kalit.
 * Nomlar — `enums.schoolSubject` tarjimalarida (eski `enums.subject` boshqa, Growth Learning lug'ati).
 */
export const SUBJECT_KEYS = [
  'PRIMARY',
  'NATIVE',
  'LITERATURE',
  'UZBEK',
  'RUSSIAN',
  'ENGLISH',
  'FOREIGN_OTHER',
  'MATH',
  'ALGEBRA',
  'GEOMETRY',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'GEOGRAPHY',
  'HISTORY',
  'LAW',
  'EDUCATION',
  'INFORMATICS',
  'TECHNOLOGY',
  'MUSIC',
  'ART',
  'DRAWING',
  'PHYSICAL_EDUCATION',
  'DEFENSE',
  'ECONOMICS',
  'OTHER',
] as const;

export type SubjectKey = (typeof SUBJECT_KEYS)[number];

/**
 * Dars yuklamasi (TZ P14): xodim × sinf × fan [× guruh] × muddat — fan o'qituvchisi huquqlarining YAGONA manbai.
 * Faol: `startsOn <= bugun` va (`endsOn` yo'q yoki `>= bugun`). Backend `GET /school/teaching-assignments` qatori.
 */
export type TeachingAssignment = {
  id: Id;
  staffId: Id;
  staffName: string;
  staffRole: RoleKey;
  classId: Id;
  className: string;
  /** `null` — fan hali belgilanmagan (eski xodim–sinf bog'lanishidan yoki xodim formasidan). */
  subject: SubjectKey | null;
  /** Maktabning o'z fani (`subject = OTHER`); lug'atdagi fan — `null`. */
  customSubjectId: Id | null;
  /** Maktab fanining nomi (`customSubjectId` bo'lsa); lug'atdagi fan — `null`. */
  subjectName: string | null;
  /** Guruhga bo'lingan dars (masalan «1-guruh»); `null` — butun sinf. */
  groupName: string | null;
  startsOn: IsoDate;
  endsOn: IsoDate | null;
  /** Bugun amal qiladi (boshlangan va tugamagan). */
  active: boolean;
  createdAt: IsoDateTime;
};

/**
 * Maktabning o'z fani (lug'atda yo'q: «Arab tili», «Robototexnika») — `GET /school/custom-subjects`. Dars yuklamasida
 * `subject = OTHER` + `customSubjectId`, dars jadvalida — nomi matn sifatida. `inUse` — biror yuklamada ishlatilgan (o'chirib bo'lmaydi).
 */
export type CustomSubject = { id: Id; name: string; inUse: boolean };

/** `active` — tugamaganlar (bugungi va kelajakdagi); `all` — tugaganlari ham. */
export type TeachingStatusFilter = 'active' | 'all';

export type TeachingFilter = { classId?: Id; staffId?: Id; status?: TeachingStatusFilter };

/** Xodimning sinfdagi «shlyapasi»: sinf rahbari va / yoki fan o'qituvchisi (`/school/auth/me` → `classes`). */
export type TeachingHat = 'HOMEROOM' | 'TEACHER';

export type MeClass = { id: Id; name: string; hats: TeachingHat[]; subjects: SubjectKey[] };
