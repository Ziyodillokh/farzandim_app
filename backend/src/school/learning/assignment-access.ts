// Topshiriqni boshqarish (TZ P03): tekshirish va o'chirish — muallif yoki butun maktab rahbariyati (direktor / admin,
// ya'ni butun maktab doirasidagi `learning.assign`). Boshqa sinf rahbari yoki o'qituvchi sinfi mos kelsa ham
// birovning topshirig'i va bolalar ishlariga tegmaydi. Direktor tekshiruvi — egasining 2026-11-10 qarori.
// Xodim ketsa, direktor yoki admin topshiriqlarni boshqa o'qituvchiga o'tkazadi (`transferAssignments`).

import { actorCan, allowedClassIds, SchoolActor } from '../auth/school-actor';

export function canManageAssignment(actor: SchoolActor, assignment: { byStaffId: string }): boolean {
  return actorCan(actor, 'learning.assign') && (assignment.byStaffId === actor.staffId || allowedClassIds(actor) === null);
}
