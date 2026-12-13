import type { DeviceOs, Guardian, GuardianRelation, ParentLinkStatus, SchoolClass, Staff, Student } from '@/data/contracts';
import { hashString, Random } from '@/lib/rng';
import { FEMALE_NAMES, MALE_NAMES, patronymic, SURNAME_STEMS, surname, TEACHER_POSITIONS } from './names';

export type Family = { id: string; guardianIds: string[]; primaryGuardianId: string; studentIds: string[] };

export type PeopleSeed = { staff: Staff[]; students: Student[]; guardians: Guardian[]; families: Family[] };

/** Demo hisoblar bilan bog'langan qat'iy xodimlar. */
export const FIXED_STAFF = {
  director: 'stf-director',
  admin: 'stf-admin',
  homeroom7a: 'stf-homeroom-7a',
  psychologist: 'stf-psychologist',
  /** Ikkinchi psixolog — «navbatchi o'rinbosar» sifatida tanlanadi (demo hisobi yo'q). */
  psychologistDeputy: 'stf-psychologist-2',
  duty: 'stf-duty',
  accountant: 'stf-accountant',
  /** Fan o'qituvchisi (demo hisob `ustoz`, TZ P08): 7-A, 8-A, 9-A da fizika — sinf rahbari emas. */
  teacher: 'stf-teacher',
  /** Zavuch — o'quv ishlari bo'yicha direktor o'rinbosari (demo hisob `zavuch`). */
  zavuch: 'stf-zavuch',
} as const;

function phone(rng: Random): string {
  const op = rng.pick(['90', '91', '93', '94', '95', '97', '98', '99', '88', '33']);
  const a = String(rng.int(100, 999));
  const b = String(rng.int(10, 99));
  const c = String(rng.int(10, 99));
  return `+998 ${op} ${a} ${b} ${c}`;
}

/**
 * Taklif kodi — backend bilan bir xil 8 belgi. Tasodifiy sondan aynan 6 tasi olinadi
 * (avvalgidek): seed ketma-ketligi va undan keyingi barcha demo ma'lumot o'zgarmaydi;
 * oxirgi 2 belgi shu 6 belgidan hisoblanadi.
 */
function inviteCode(rng: Random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const head = Array.from({ length: 6 }, () => alphabet[rng.int(0, alphabet.length - 1)]).join('');
  const tail = [0, 1].map((i) => alphabet[hashString(`${head}:${i}`) % alphabet.length]).join('');
  return head + tail;
}

function deviceFor(rng: Random, grade: number): DeviceOs {
  const noPhone = grade <= 4 ? 0.45 : grade <= 6 ? 0.12 : 0.05;
  if (rng.bool(noPhone)) return 'NONE';
  return rng.bool(0.34) ? 'IOS' : 'ANDROID';
}

function linkStatus(rng: Random): ParentLinkStatus {
  const r = rng.float();
  if (r < 0.68) return 'LINKED';
  if (r < 0.85) return 'INVITED';
  return 'NOT_INVITED';
}

function makeStaff(id: string, fullName: string, position: string, role: Staff['role'], rng: Random, extra?: Partial<Staff>): Staff {
  return {
    id,
    fullName,
    position,
    role,
    phone: phone(rng),
    email: `${id.replace('stf-', '')}@pnm.demo.uz`,
    classIds: [],
    username: null,
    active: true,
    ...extra,
  };
}

export function buildPeople(classes: SchoolClass[], academicYear: number, baseIso: string, seed: number): PeopleSeed {
  const rng = new Random(seed);
  const staff: Staff[] = [
    makeStaff(FIXED_STAFF.director, 'Yusupova Nodira Azimovna', 'Maktab direktori', 'DIRECTOR', rng, { username: 'direktor' }),
    makeStaff(FIXED_STAFF.admin, 'Toshmatov Sardor Akmalovich', 'Maktab administratori (kotib)', 'ADMIN', rng, {
      username: 'admin',
    }),
    makeStaff(FIXED_STAFF.psychologist, 'Sobirova Lola Baxromovna', 'Maktab psixologi', 'PSYCHOLOGIST', rng, { username: 'psixolog' }),
    makeStaff(FIXED_STAFF.duty, 'Ergashev Bobur Olimovich', 'Navbatchi administrator (kirish nuqtasi)', 'DUTY', rng, {
      username: 'navbatchi',
    }),
  ];

  // Sinf rahbarlari — har sinfga bitta; 7-A — demo hisob.
  const usedNames = new Set(staff.map((s) => s.fullName));
  const teacherName = (female: boolean): string => {
    for (;;) {
      const stem = rng.pick(SURNAME_STEMS);
      const first = rng.pick(female ? FEMALE_NAMES : MALE_NAMES);
      const father = rng.pick(MALE_NAMES).replace(/'/g, '');
      const suffix = female ? 'ovna' : 'ovich';
      const name = `${surname(stem, female)} ${first} ${father}${suffix}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
  };

  for (const cls of classes) {
    const isDemo = cls.id === 'cls-7a';
    const id = isDemo ? FIXED_STAFF.homeroom7a : `stf-hr-${cls.grade}${cls.letter.toLowerCase()}`;
    const female = isDemo ? true : rng.bool(0.72);
    const position = cls.grade <= 4 ? 'Boshlang\'ich sinf o\'qituvchisi' : rng.pick(TEACHER_POSITIONS.slice(0, 11));
    const fullName = isDemo ? 'Rasulova Malika Hamidovna' : teacherName(female);
    usedNames.add(fullName);
    staff.push(
      makeStaff(id, fullName, isDemo ? 'Matematika o\'qituvchisi' : position, 'HOMEROOM', rng, {
        classIds: [cls.id],
        username: isDemo ? 'sinf7a' : null,
      }),
    );
    cls.homeroomStaffId = id;
  }

  // Fan o'qituvchilari (sinf rahbari emas).
  for (let i = 0; i < 18; i++) {
    const female = rng.bool(0.65);
    staff.push(makeStaff(`stf-t-${i + 1}`, teacherName(female), rng.pick(TEACHER_POSITIONS), 'TEACHER', rng));
  }

  // Oilalar → o'quvchilar va ota-onalar.
  const capacity = new Map(classes.map((c) => [c.id, rng.int(24, 28)]));
  const students: Student[] = [];
  const guardians: Guardian[] = [];
  const families: Family[] = [];
  const usedCodes = new Set<string>();
  let studentSeq = 0;
  let guardianSeq = 0;

  const studentCode = (): string => {
    for (;;) {
      const code = `P-${rng.int(1000, 9999)}`;
      if (!usedCodes.has(code)) {
        usedCodes.add(code);
        return code;
      }
    }
  };

  const newGuardian = (fullName: string, relation: GuardianRelation): Guardian => {
    guardianSeq += 1;
    const status = linkStatus(rng);
    const invited = status === 'INVITED';
    return {
      id: `grd-${guardianSeq}`,
      fullName,
      phone: phone(rng),
      relation,
      linkStatus: status,
      inviteCode: invited ? inviteCode(rng) : null,
      inviteExpiresAt: invited ? `${baseIso}T18:00:00.000Z` : null,
      linkedAt: status === 'LINKED' ? `${academicYear}-09-0${rng.int(2, 9)}T10:00:00.000Z` : null,
    };
  };

  const classOrder = rng.shuffle(classes);
  for (const cls of classOrder) {
    while ((capacity.get(cls.id) ?? 0) > 0) {
      const stem = rng.pick(SURNAME_STEMS);
      const fatherFirst = rng.pick(MALE_NAMES);
      const motherFirst = rng.pick(FEMALE_NAMES);
      const familyId = `fam-${families.length + 1}`;

      const famGuardians: Guardian[] = [];
      const hasMother = rng.bool(0.93);
      const hasFather = !hasMother || rng.bool(0.8);
      if (hasMother) famGuardians.push(newGuardian(`${surname(stem, true)} ${motherFirst}`, 'MOTHER'));
      if (hasFather) famGuardians.push(newGuardian(`${surname(stem, false)} ${fatherFirst}`, 'FATHER'));
      if (rng.bool(0.03)) famGuardians.push(newGuardian(`${surname(stem, true)} ${rng.pick(FEMALE_NAMES)}`, 'GRANDPARENT'));
      guardians.push(...famGuardians);

      const childCount = rng.float() < 0.6 ? 1 : rng.float() < 0.8 ? 2 : 3;
      const targets: SchoolClass[] = [cls];
      for (let k = 1; k < childCount; k++) {
        const options = classes.filter(
          (c) => (capacity.get(c.id) ?? 0) > 0 && !targets.some((t) => t.grade === c.grade) && c.id !== cls.id,
        );
        if (options.length === 0) break;
        targets.push(rng.pick(options));
      }

      const famStudentIds: string[] = [];
      for (const target of targets) {
        const left = capacity.get(target.id) ?? 0;
        if (left <= 0) continue;
        capacity.set(target.id, left - 1);
        studentSeq += 1;
        const female = rng.bool(0.49);
        const birthYear = academicYear - 6 - target.grade - (rng.bool(0.25) ? 1 : 0);
        const month = rng.int(1, 12);
        const day = rng.int(1, 28);
        const student: Student = {
          id: `stu-${studentSeq}`,
          lastName: surname(stem, female),
          firstName: rng.pick(female ? FEMALE_NAMES : MALE_NAMES),
          middleName: patronymic(fatherFirst, female),
          gender: female ? 'FEMALE' : 'MALE',
          birthDate: `${birthYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          classId: target.id,
          device: deviceFor(rng, target.grade),
          guardianIds: famGuardians.map((g) => g.id),
          studentCode: studentCode(),
          enrolledAt: `${academicYear - (target.grade - 1)}-09-02`,
          archived: false,
        };
        students.push(student);
        famStudentIds.push(student.id);
      }

      const primary = famGuardians[0];
      if (primary && famStudentIds.length > 0) {
        families.push({ id: familyId, guardianIds: famGuardians.map((g) => g.id), primaryGuardianId: primary.id, studentIds: famStudentIds });
      }
    }
  }

  staff.push(buildDeputyPsychologist(), buildAccountant(), buildDemoTeacher(), buildZavuch());

  return { staff, students, guardians, families };
}

/**
 * Ikkinchi psixolog. RNG ishlatilmaydi (seed determinizmi o'zgarmasin) va ro'yxat oxiriga qo'shiladi —
 * qolgan xodimlar, o'quvchilar va portretlar avvalgidek qoladi.
 */
export function buildDeputyPsychologist(): Staff {
  return {
    id: FIXED_STAFF.psychologistDeputy,
    fullName: 'Karimova Kamola Rustamovna',
    position: 'Maktab psixologi (o\'rinbosar)',
    role: 'PSYCHOLOGIST',
    phone: '+998 90 555 01 02',
    email: 'psychologist-2@pnm.demo.uz',
    classIds: [],
    username: null,
    active: true,
  };
}

/** Demo fan o'qituvchisining sinflari: 7-A (sinf rahbari demo hisobi bilan bir sinf) va yuqori sinflar. */
export const DEMO_TEACHER_CLASS_IDS: readonly string[] = ['cls-7a', 'cls-8a', 'cls-9a'];

/** Fan o'qituvchisi (demo hisob `ustoz`). RNG ishlatilmaydi — seed determinizmi o'zgarmaydi; yuklama sinflardan quriladi. */
export function buildDemoTeacher(): Staff {
  return {
    id: FIXED_STAFF.teacher,
    fullName: 'Qodirov Jasur Baxtiyorovich',
    position: 'Fizika o\'qituvchisi',
    role: 'TEACHER',
    phone: '+998 90 555 05 06',
    email: 'teacher@pnm.demo.uz',
    classIds: [...DEMO_TEACHER_CLASS_IDS],
    username: 'ustoz',
    active: true,
  };
}

/** Buxgalter (demo hisob `buxgalter`). RNG ishlatilmaydi — seed determinizmi o'zgarmaydi. */
export function buildAccountant(): Staff {
  return {
    id: FIXED_STAFF.accountant,
    fullName: 'Rahimova Gulnora Shavkatovna',
    position: 'Bosh buxgalter',
    role: 'ACCOUNTANT',
    phone: '+998 90 555 03 04',
    email: 'accountant@pnm.demo.uz',
    classIds: [],
    username: 'buxgalter',
    active: true,
  };
}

/** Zavuch (demo hisob `zavuch`). RNG ishlatilmaydi va ro'yxat oxiriga qo'shiladi — seed determinizmi o'zgarmaydi. */
export function buildZavuch(): Staff {
  return {
    id: FIXED_STAFF.zavuch,
    fullName: 'Islomova Dilfuza Anvarovna',
    position: 'O\'quv ishlari bo\'yicha direktor o\'rinbosari',
    role: 'ACADEMIC_DEPUTY',
    phone: '+998 90 555 07 08',
    email: 'zavuch@pnm.demo.uz',
    classIds: [],
    username: 'zavuch',
    active: true,
  };
}
