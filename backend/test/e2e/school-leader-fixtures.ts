// Rahbar telefoni e2e yordamchilari: dunyo vasiysi (Vali ota-onasi) uchun to'lov eslatmasi va ochiq chek (TZ U60),
// rahbariyatga bildirilgan suhbat (U55) — barqaror identifikator bilan (rahbar matritsasidagi proba yo'li shu id'ni
// ishlatadi; qayta chaqirilsa — boshlang'ich holatga).

import { StorageService } from '../../src/common/storage/storage.service';
import { AttendanceClock } from '../../src/school/attendance/attendance-time';
import { SchoolCryptoService } from '../../src/school/common/school-crypto.service';
import type { TestApp } from './test-app';
import type { World } from './school-attendance-fixtures';

export const probeVerificationId = (w: World) => `${w.schoolId}-probe-verification`;

export async function seedVerification(t: TestApp, w: World, options: { receipt?: boolean } = {}): Promise<string> {
  const id = probeVerificationId(w);
  const paymentId = `${w.schoolId}-probe-payment`;
  await t.prisma.schoolPaymentReminder.upsert({
    where: { id: paymentId },
    create: { id: paymentId, schoolId: w.schoolId, guardianId: w.guardianId, studentIds: [w.vali], nextDate: '2026-10-01' },
    // Qayta chaqirilsa — boshlang'ich holat (oldingi proba sanani surgan bo'lishi mumkin).
    update: { nextDate: '2026-10-01', paused: false, prepaidMonths: 0 },
  });
  const receipt = options.receipt === false ? { receiptKey: null, receiptType: null, receiptSize: null } : { receiptKey: `receipts/${w.schoolId}/${id}.jpg`, receiptType: 'image/jpeg', receiptSize: 3 };
  const data = { status: 'OPEN', answer: null, answeredByStaffId: null, answeredAt: null, ...receipt };
  await t.prisma.schoolVerificationRequest.upsert({
    where: { id },
    create: { id, schoolId: w.schoolId, guardianId: w.guardianId, paymentReminderId: paymentId, message: "To'ladim, tekshiring", ...data },
    update: data,
  });
  return id;
}

/** Soxta saqlash (`fakeStorage`) chek rasmini qaytarsin — proksi oqimini tekshirish uchun (faqat shu test ilovasida). */
export const RECEIPT_BYTES = Buffer.from('chek-rasmi');
export function stubReceiptObject(t: TestApp): void {
  const storage = t.app.get(StorageService) as unknown as { getObject: (bucket: string, key: string) => Promise<{ body: Buffer; contentType: string }> };
  storage.getObject = async () => ({ body: RECEIPT_BYTES, contentType: 'image/jpeg' });
}

/** Vali onasining sinf rahbariga yozgan, rahbariyatga bildirilgan OCHIQ suhbati (bitta ota-ona xabari bilan). */
export async function seedEscalatedThread(t: TestApp, w: World): Promise<string> {
  const id = `${w.schoolId}-probe-thread`;
  const homeroom = await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: w.classA }, select: { homeroomStaffId: true } });
  const state = { status: 'OPEN', resolvedAt: null, escalatedAt: new Date(), staffUnread: 1, parentUnread: 0, lastAuthor: 'PARENT' };
  await t.prisma.schoolParentThread.upsert({
    where: { id },
    create: { id, schoolId: w.schoolId, staffId: homeroom.homeroomStaffId!, studentId: w.vali, guardianId: w.guardianId, ...state },
    update: state,
  });
  await t.prisma.schoolParentMessage.deleteMany({ where: { threadId: id } });
  // Test soatidan bir daqiqa oldin — keyingi javoblar (soat bo'yicha yoziladi) undan keyin turadi.
  const createdAt = new Date(t.app.get(AttendanceClock).now().getTime() - 60_000);
  await t.prisma.schoolParentMessage.create({
    data: { threadId: id, author: 'PARENT', topic: 'ABSENCE', bodyEnc: t.app.get(SchoolCryptoService).encrypt('Ertaga farzandim kelmaydi'), createdAt },
  });
  return id;
}
