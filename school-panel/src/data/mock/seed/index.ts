import { assignAllPortraits } from '@/lib/staff-avatar';
import { toIsoDate } from '../calendar';
import { buildPsychSeed } from '../psych/seed';
import type { Tables } from '../tables';
import { buildAccess } from './access';
import { buildParentThreads } from './parent-threads';
import { buildCards } from './cards';
import { buildGateDevices } from './gates';
import { buildStaffCards } from './staff-cards';
import { buildAudit, buildEarlyExits } from './audit';
import { buildCareRequests, buildCareSettings, buildQuestions, buildSurveys } from './care';
import { buildAnnouncements, buildPayments, buildReminders, buildVerifications } from './comms';
import { buildSubmissions, buildWrittenAssignments } from './homework';
import { buildActivity, buildAssignments, buildMaterials } from './learning';
import { buildNotifications, buildStaffAnnouncements } from './notifications';
import { buildPeople } from './people';
import { buildDevices, buildExceptions, buildPolicies, INITIAL_EMERGENCY } from './school-mode';
import { academicYearStart, buildClasses, buildHolidays, buildSchool, buildShifts } from './structure';
import { buildTeachingAssignments, withDemoTeachingLoad } from './teaching';
import { buildTimetables } from './timetable';

/**
 * Demo maktab — deterministik: bir xil `seed` va sana → bir xil ma'lumot.
 * Bugungi davomat bu yerda YARATILMAYDI — uni simulyator jonli "o'ynaydi".
 */
export function generateSeed(seed: number, now: Date): Tables {
  const baseIso = toIsoDate(now);
  const school = buildSchool(now);
  const shifts = buildShifts();
  const holidays = buildHolidays(now);
  const classes = buildClasses();
  const built = buildPeople(classes, academicYearStart(now), baseIso, seed);
  // Demo fan o'qituvchilari sinflarsiz yaratiladi — «Dars yuklamasi» to'liq ko'rinishi uchun lavozimiga mos sinflar.
  const people = { ...built, staff: withDemoTeachingLoad(built.staff, classes) };

  const sizes = new Map<string, number>();
  for (const s of people.students) sizes.set(s.classId, (sizes.get(s.classId) ?? 0) + 1);

  const questions = buildQuestions();
  const { surveys, responses } = buildSurveys(baseIso, classes, people.students, questions, seed);
  const payments = buildPayments(people.families, baseIso, seed);
  const careRequests = buildCareRequests(people.students, baseIso);
  const assignments = [...buildAssignments(baseIso), ...buildWrittenAssignments(baseIso)];
  const teachingAssignments = buildTeachingAssignments(people.staff, classes, school.quarters[0]?.start ?? baseIso);
  const access = buildAccess({ students: people.students, guardians: people.guardians, classes, staff: people.staff, teachingAssignments, baseIso, seed });

  return {
    school,
    shifts,
    classes,
    holidays,
    staff: assignAllPortraits(people.staff),
    students: people.students,
    guardians: people.guardians,
    attendance: [],
    attendanceEvents: [],
    earlyExits: buildEarlyExits(people.students, baseIso),
    parentNotifications: [],
    policies: buildPolicies(),
    exceptions: buildExceptions(people.students, baseIso),
    devices: buildDevices(people.students, seed, now.toISOString()),
    emergency: INITIAL_EMERGENCY,
    announcements: buildAnnouncements(baseIso, people.guardians.length, seed),
    reminders: buildReminders(baseIso),
    payments,
    verifications: buildVerifications(payments, baseIso),
    careQuestions: questions,
    careSurveys: surveys,
    careResponses: responses,
    careRequests,
    careSettings: buildCareSettings(baseIso),
    materials: buildMaterials(),
    assignments,
    submissions: buildSubmissions(assignments, people.students, baseIso),
    activity: buildActivity(classes, sizes, baseIso),
    audit: buildAudit(people.staff, baseIso),
    ...buildPsychSeed({ classes, students: people.students }, baseIso, seed),
    notifications: [...buildNotifications(careRequests), ...access.notifications, ...buildStaffAnnouncements(people.staff, baseIso)],
    access: access.access,
    studentNotes: [],
    timetables: buildTimetables(classes, shifts),
    parentThreads: buildParentThreads({ students: people.students, guardians: people.guardians, baseIso }),
    cards: buildCards(people.students),
    cardTaps: [],
    cardReservations: [],
    staffCards: buildStaffCards(people.staff),
    staffCardReservations: [],
    staffDays: [],
    gateDevices: buildGateDevices(people.staff, baseIso),
    teachingAssignments,
    substitutions: [],
    sim: { date: '', processedUntilMinute: -1 },
  };
}
