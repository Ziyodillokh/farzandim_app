// Do'kon tekshiruvchilari hisoblari va demo maktab chegarasi (TZ U05, P23).
// Ozodlik IKKI belgiga tayanadi: xodimning `storeReviewer` belgisi va maktabning `isDemo` belgisi. Haqiqiy maktabda
// biror sabab bilan `storeReviewer` qo'yilib qolsa ham, hech qanday ozodlik amal qilmaydi.

import { Prisma } from '@prisma/client';

export interface ReviewerFlags {
  storeReviewer: boolean;
  school: { isDemo: boolean };
}

/** Demo maktabdagi App Store / Google Play tekshiruvchisi hisobi. */
export function isStoreReviewer(staff: ReviewerFlags | null | undefined): boolean {
  return staff?.storeReviewer === true && staff.school.isDemo === true;
}

/** `isStoreReviewer` uchun kerakli ustunlar. */
export const reviewerFlagsSelect = { storeReviewer: true, school: { select: { isDemo: true } } } satisfies Prisma.SchoolStaffSelect;

/**
 * Maktablararo hisobot, monitoring va reyting yig'malari uchun filtr: demo maktab ularga kirmasligi kerak. Hozircha
 * backend'da bunday yig'ma yo'q (milliy monitoring sahifasi — sintetik); yangisi yozilsa — `where: { ...REAL_SCHOOL }`
 * yoki `school: REAL_SCHOOL` bilan. Kunlik ish cron'lari (davomat, pushlar) esa demo maktabda ham ishlaydi — tekshiruvchi
 * haqiqiy oqimni ko'radi, natijasi kechasi tozalanadi.
 */
export const REAL_SCHOOL = { isDemo: false } as const satisfies Prisma.SchoolWhereInput;
