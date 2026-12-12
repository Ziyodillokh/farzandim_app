import type { CustomSubject, TeachingAssignment } from '@/data/contracts';
import type { teachingService } from '@/data/mock/services/teaching';
import { http } from '../client';

const BASE = '/school/teaching-assignments';
const SUBJECTS = '/school/custom-subjects';
const id = (v: string) => encodeURIComponent(v);

/** Dars yuklamasi — backend `TeachingAssignmentsController` (`teaching.manage`). */
export const teachingHttp: typeof teachingService = {
  list: (filter = {}) => http<TeachingAssignment[]>('GET', BASE, { query: { classId: filter.classId, staffId: filter.staffId, status: filter.status } }),
  create: (input) => http<TeachingAssignment>('POST', BASE, { body: input }),
  update: (assignmentId, input) => http<TeachingAssignment>('PATCH', `${BASE}/${id(assignmentId)}`, { body: input }),
  /** Maktab fanlari — backend `CustomSubjectsController` (ro'yxat / qo'shish: `teaching.manage` yoki `timetable.manage`; o'chirish: `teaching.manage`). */
  customSubjects: () => http<CustomSubject[]>('GET', SUBJECTS),
  createCustomSubject: (input) => http<CustomSubject>('POST', SUBJECTS, { body: input }),
  deleteCustomSubject: (subjectId) => http<void>('DELETE', `${SUBJECTS}/${id(subjectId)}`),
};
