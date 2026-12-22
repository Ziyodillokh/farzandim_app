// Raqamlarni tiklash — so'rovning o'zidagi xatolar (bazasiz): Verhoeff, takror raqam va takror ega, har qatorga sabab.

import { verhoeffDigit } from './card-number';
import { requestProblems, restoreAuditEntry } from './card-number-restore';

const valid = (body: string) => `${body}${verhoeffDigit(body)}`;

describe('requestProblems', () => {
  const A = valid('600000001');
  const B = valid('600000002');
  const C = valid('600000003');

  it("to'g'ri, takrorsiz so'rov — xato yo'q", () => {
    expect(
      requestProblems([
        { ownerId: 'o1', number: A },
        { ownerId: 'o2', number: B },
      ]),
    ).toEqual([]);
  });

  it("Verhoeff, uzunlik, boshida nol; takror raqam va takror ega — barcha mos qatorlarga", () => {
    const wrongCheck = `${A.slice(0, 9)}${(Number(A[9]) + 1) % 10}`;
    expect(
      requestProblems([
        { ownerId: 'o1', number: wrongCheck },
        { ownerId: 'o2', number: '0123456789' },
        { ownerId: 'o3', number: A.slice(0, 9) },
        { ownerId: 'o4', number: B },
        { ownerId: 'o5', number: B },
        { ownerId: 'o6', number: C },
        { ownerId: 'o6', number: valid('600000004') },
      ]),
    ).toEqual([
      { index: 0, code: 'INVALID_NUMBER' },
      { index: 1, code: 'INVALID_NUMBER' },
      { index: 2, code: 'INVALID_NUMBER' },
      { index: 3, code: 'DUPLICATE_NUMBER' },
      { index: 4, code: 'DUPLICATE_NUMBER' },
      { index: 5, code: 'DUPLICATE_OWNER' },
      { index: 6, code: 'DUPLICATE_OWNER' },
    ]);
  });

  it('audit yozuvi faqat sonni saqlaydi', () => {
    expect(restoreAuditEntry('STUDENT', 3)).toEqual({
      module: 'STUDENTS',
      action: 'card.restore',
      summary: "3 ta o'quvchining karta raqami tiklandi",
      params: { count: 3 },
    });
    expect(restoreAuditEntry('STAFF', 2)).toMatchObject({ module: 'STAFF', action: 'card.restore', params: { count: 2 } });
  });
});
