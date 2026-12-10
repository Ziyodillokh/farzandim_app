// Kelmagan o'quvchining oilasi (dizayn D04, D05 — «ota-onaga xabar ketdi · 08:45», «ilovasiz oila»):
// - `parentNotifiedAt` — shu kungi «kelmadi» xabari (`SchoolParentNotice`, `ABSENT`) birorta ota-onaga YETKAZILGAN eng erta
//   payt; yetkazilmagan (FCM xatosi) yoki boshqa kungi xabar hisobga kirmaydi;
// - `parentApp` — o'quvchining Parvoz Parents'ga ulangan (`LINKED`, foydalanuvchisi bor) vasiysi bormi — xabar
//   jo'natish qoidasi bilan bir xil (`AttendanceNotifyService.hasParentUsers`).
// Xodim nomi, kim belgilagani yoki qachon belgilagani yo'q («Ustoz kafolati»).

import { PrismaService } from '../../common/database/prisma.service';

export interface ParentReachView {
  parentNotifiedAt: string | null;
  parentApp: boolean;
}

export type ParentReach = (studentId: string) => ParentReachView;

export async function loadParentReach(prisma: PrismaService, studentIds: readonly string[], date: string): Promise<ParentReach> {
  if (studentIds.length === 0) return () => ({ parentNotifiedAt: null, parentApp: false });
  const ids = [...studentIds];
  const [notices, linked] = await Promise.all([
    prisma.schoolParentNotice.groupBy({
      by: ['studentId'],
      where: { studentId: { in: ids }, date, kind: 'ABSENT', delivered: true },
      _min: { at: true },
    }),
    prisma.schoolStudentGuardian.findMany({
      where: { studentId: { in: ids }, guardian: { userId: { not: null }, linkStatus: 'LINKED' } },
      select: { studentId: true },
      distinct: ['studentId'],
    }),
  ]);
  const notifiedAt = new Map(notices.map((n) => [n.studentId, n._min.at?.toISOString() ?? null]));
  const withApp = new Set(linked.map((l) => l.studentId));
  return (studentId) => ({ parentNotifiedAt: notifiedAt.get(studentId) ?? null, parentApp: withApp.has(studentId) });
}
