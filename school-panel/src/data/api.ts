/**
 * Ilova servislari — YAGONA kirish nuqtasi. Hozir mock (brauzer xotirasi);
 * keyin Parvoz backend'iga ulanganda shu fayl `http` servislarini qaytaradi
 * (`NEXT_PUBLIC_DATA_SOURCE=http`), UI kodi o'zgarmaydi.
 */
import { accessService } from './mock/services/access';
import { assessmentsService } from './mock/services/assessments';
import { attendanceService } from './mock/services/attendance';
import { classesService } from './mock/services/classes';
import { demoService } from './mock/services/demo';
import { schoolService } from './mock/services/school';
import { searchService } from './mock/services/search';
import { auditService, staffService } from './mock/services/staff';
import { guardiansService, studentsService } from './mock/services/students';
import { careService } from './mock/services/care';
import { commsService } from './mock/services/comms';
import { dashboardService } from './mock/services/dashboard';
import { developmentService } from './mock/services/development';
import { learningService } from './mock/services/learning';
import { linkRequestsService } from './mock/services/link-requests';
import { notificationsService } from './mock/services/notifications';
import { parentsService } from './mock/services/parents';
import { profileService } from './mock/services/profile';
import { reportsService } from './mock/services/reports';
import { schoolModeService } from './mock/services/school-mode';
import { timetableService } from './mock/services/timetable';
import { inboxService } from './mock/services/inbox';
import { escalationsService } from './mock/services/escalations';
import { cardBatchService } from './mock/services/card-batches';
import { cardsService } from './mock/services/cards';
import { gatesService } from './mock/services/gates';
import { staffTimeService } from './mock/services/staff-time';
import { staffCardBatchService } from './mock/services/staff-card-batches';
import { teachingService } from './mock/services/teaching';

import { createHttpApi } from './http';
import { isHttpMode } from './source';

const mockApi = {
  school: schoolService,
  classes: classesService,
  students: studentsService,
  guardians: guardiansService,
  staff: staffService,
  audit: auditService,
  search: searchService,
  attendance: attendanceService,
  schoolMode: schoolModeService,
  timetable: timetableService,
  comms: commsService,
  care: careService,
  learning: learningService,
  reports: reportsService,
  dashboard: dashboardService,
  profile: profileService,
  assessments: assessmentsService,
  development: developmentService,
  notifications: notificationsService,
  parents: parentsService,
  access: accessService,
  linkRequests: linkRequestsService,
  inbox: inboxService,
  escalations: escalationsService,
  cards: cardsService,
  cardBatches: cardBatchService,
  gates: gatesService,
  staffTime: staffTimeService,
  staffCardBatches: staffCardBatchService,
  teaching: teachingService,
  demo: demoService,
};

export type Api = typeof mockApi;

/** `NEXT_PUBLIC_DATA_SOURCE=http` — backend; aks holda brauzerdagi demo. */
export const api: Api = isHttpMode ? createHttpApi() : mockApi;
