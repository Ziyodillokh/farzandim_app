import type { ClassTimetable, SavedClassTimetable, SubstitutionList, SubstitutionView } from '@/data/contracts';
import type { timetableService } from '@/data/mock/services/timetable';
import { http } from '../client';

type Timetable = typeof timetableService;
const BASE = '/school/timetable/classes';
const SUBSTITUTIONS = '/school/timetable/substitutions';
const id = (v: string) => encodeURIComponent(v);

/**
 * Dars jadvali: `GET` o'qiydi, `PUT` haftani to'liq almashtiradi (noto'g'ri davr/kun/takror/o'qituvchi — 400; `teaching.manage`
 * egasi saqlasa — dars yuklamasi jadvaldan tuziladi, javobda `teachingSync`). O'rinbosarlar (TZ U37, `timetable.manage`):
 * ro'yxat (`?classId`), tayinlash (shu darsda bor — 409), olib tashlash (o'tgan kunniki — 409).
 */
export const timetableHttp: Timetable = {
  get: (classId) => http<ClassTimetable>('GET', `${BASE}/${id(classId)}`),
  save: (classId, input) => http<SavedClassTimetable>('PUT', `${BASE}/${id(classId)}`, { body: input }),
  substitutions: (classId) => http<SubstitutionList>('GET', SUBSTITUTIONS, { query: { classId } }),
  addSubstitution: (input) => http<SubstitutionView>('POST', SUBSTITUTIONS, { body: input }),
  removeSubstitution: (substitutionId) => http<{ id: string }>('DELETE', `${SUBSTITUTIONS}/${id(substitutionId)}`),
};
