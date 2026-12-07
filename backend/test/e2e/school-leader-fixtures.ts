// Rahbar telefoni (TZ U60) e2e yordamchisi: dunyo vasiysi (Vali ota-onasi) uchun to'lov eslatmasi va ochiq chek —
// barqaror identifikator bilan (rahbar matritsasidagi proba yo'li shu id'ni ishlatadi; qayta chaqirilsa — OCHIQ holatga).

import { StorageService } from '../../src/common/storage/storage.service';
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
