// Xodimning sinf doirasi (TZ P14) — IKKI bog'lanishdan: faol dars yuklamasi (fan o'qituvchisi) va sinf rahbarligi
// (`SchoolClass.homeroomStaffId`). Dars jadvali va eski `SchoolStaffClass` huquq bermaydi. Bitta joyda: guard, `/me`,
// bildirishnoma oluvchilari bir xil qoidani ishlatadi.

import { Prisma } from '@prisma/client';
import { tashkentDay } from '../../common/time/tashkent';

/** Faol dars yuklamasi: boshlangan va tugamagan (`today` — Toshkent kuni, YYYY-MM-DD). */
export function activeTeachingWhere(today: string): Prisma.SchoolTeachingAssignmentWhereInput {
  return { startsOn: { lte: today }, OR: [{ endsOn: null }, { endsOn: { gte: today } }] };
}

/** Xodim qatoridan sinf doirasini olish uchun `select` bo'lagi. */
export function staffScopeSelect(today: string = tashkentDay()) {
  return {
    homeroomOf: { select: { id: true } },
    teachingAssignments: { where: activeTeachingWhere(today), select: { classId: true } },
  } satisfies Prisma.SchoolStaffSelect;
}

export interface StaffScope {
  teachingClassIds: string[];
  homeroomClassIds: string[];
}

export function scopeOf(row: { homeroomOf: ReadonlyArray<{ id: string }>; teachingAssignments: ReadonlyArray<{ classId: string }> }): StaffScope {
  return {
    teachingClassIds: [...new Set(row.teachingAssignments.map((a) => a.classId))],
    homeroomClassIds: [...new Set(row.homeroomOf.map((c) => c.id))],
  };
}
