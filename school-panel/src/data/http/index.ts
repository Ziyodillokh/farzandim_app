import type { Api } from '../api';
import { notAvailable } from './not-available';
import { accessHttp, linkRequestsHttp } from './services/access';
import { assessmentsHttp } from './services/assessments';
import { attendanceHttp } from './services/attendance';
import { careHttp } from './services/care';
import { classesHttp } from './services/classes';
import { commsHttp } from './services/comms';
import { developmentHttp } from './services/development';
import { dashboardHttp, notificationsHttp, reportsHttp, searchHttp } from './services/insights';
import { escalationsHttp } from './services/escalations';
import { inboxHttp } from './services/inbox';
import { cardBatchHttp } from './services/card-batches';
import { staffTimeHttp } from './services/staff-time';
import { teachingHttp } from './services/teaching';
import { staffCardBatchHttp } from './services/staff-card-batches';
import { cardsHttp } from './services/cards';
import { gatesHttp } from './services/gates';
import { learningHttp } from './services/learning';
import { profileHttp } from './services/profile';
import { schoolHttp } from './services/school';
import { schoolModeHttp } from './services/school-mode';
import { auditHttp, staffHttp } from './services/staff';
import { timetableHttp } from './services/timetable';
import { guardiansHttp, parentsHttp, studentsHttp } from './services/students';

/**
 * Backend (http) servislari. Hali ulanmagan nom maydonlari aniq xato beradi
 * (`notAvailable`) — modul tayyor bo'lgach shu yerga qo'shiladi.
 */
export function createHttpApi(): Api {
  return {
    school: schoolHttp,
    classes: classesHttp,
    students: studentsHttp,
    guardians: guardiansHttp,
    staff: staffHttp,
    audit: auditHttp,
    search: searchHttp,
    attendance: attendanceHttp,
    schoolMode: schoolModeHttp,
    timetable: timetableHttp,
    comms: commsHttp,
    care: careHttp,
    learning: learningHttp,
    reports: reportsHttp,
    dashboard: dashboardHttp,
    profile: profileHttp,
    assessments: assessmentsHttp,
    development: developmentHttp,
    notifications: notificationsHttp,
    parents: parentsHttp,
    access: accessHttp,
    linkRequests: linkRequestsHttp,
    inbox: inboxHttp,
    escalations: escalationsHttp,
    cards: cardsHttp,
    cardBatches: cardBatchHttp,
    gates: gatesHttp,
    staffTime: staffTimeHttp,
    staffCardBatches: staffCardBatchHttp,
    teaching: teachingHttp,
    demo: notAvailable('demo'),
  };
}
