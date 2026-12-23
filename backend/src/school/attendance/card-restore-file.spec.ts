// Karta raqamlari fayli (operator skripti): ism kaliti lotin / kirill, oʻ / o' / ö, tutuq belgilari, katta-kichik harf va
// bo'shliqlardan qat'i nazar bir xil; sarlavha ustunlari nomi bo'yicha; ega faqat aynan bittasi mos kelsa. Ismlar — sintetik.

import { verhoeffDigit } from './card-number';
import { classKey, matchOwners, nameKey, ownerKindOf, readRestoreFile, RestoreFileRow } from './card-restore-file';

const valid = (body: string) => `${body}${verhoeffDigit(body)}`;

describe('nameKey', () => {
  it.each([
    ['lotin ↔ kirill', 'Gʻaybullayev Sinov', 'Ғайбуллаев Синов'],
    ['oʻ / o\' / ö / ў', 'Oʻrinova Namuna', 'Örinova Namuna'],
    ['oʻ / o\' / ö / ў', "O'rinova Namuna", 'Ўринова Намуна'],
    ['tutuq belgilari', "Ma'rufov Testjon", 'Maʼrufov Testjon'],
    ['tutuq belgilari', 'Ma’rufov Testjon', 'Маъруфов Тестжон'],
    ['tutuq belgilari', 'Ma`rufov Testjon', 'Ma‘rufov Testjon'],
    ['katta-kichik harf', 'SINOVOV BOʻRI', 'sinovov boʻri'],
    ['bo\'shliqlar', '  Sinovov    Boʻri ', 'Sinovov Boʻri'],
    ['chiziqcha — so\'z chegarasi', 'Sinovov-Boʻri', 'Sinovov Boʻri'],
    ['ye ↔ е (Алиев = Aliyev)', 'Yelkanova Sinovaliyeva', 'Елканова Синовалиева'],
    ['qo\'sh harflar', 'Abdullaxo\'jayev Sinov', 'Abdulaxojayev Sinnov'],
    ['ş / ç', 'Şamolov Çiroq', 'Shamolov Chiroq'],
  ])('%s: «%s» = «%s»', (_, a, b) => {
    expect(nameKey(a)).toBe(nameKey(b));
  });

  it('bir xil bo\'lmaganlar farqlanadi, natija — lotin harflari va bitta bo\'shliq', () => {
    expect(nameKey('Sinovov Boʻri')).toBe('sinovov bori');
    expect(nameKey('Sinovova Boʻri')).not.toBe(nameKey('Sinovov Boʻri'));
    expect(nameKey('Sinovov Boʻri Testovich')).not.toBe(nameKey('Sinovov Boʻri'));
    expect(nameKey('  ')).toBe('');
  });
});

describe('classKey va ownerKindOf', () => {
  it.each(['7-A', '7a', '7 - A', '7-а', '7-А', '7 «A»'])('sinf «%s» → 7-A', (value) => {
    expect(classKey(value)).toBe('7-A');
  });

  it('11-sinf va ikki harfli belgi', () => {
    expect(classKey('11 b')).toBe('11-B');
    expect(classKey('10-IT')).toBe('10-IT');
  });

  it.each<[string, RestoreFileRow['kind']]>([
    ["o'quvchi", 'STUDENT'],
    ['Oʻquvchi', 'STUDENT'],
    ['ЎҚУВЧИ', 'STUDENT'],
    [' xodim ', 'STAFF'],
    ['Ходим', 'STAFF'],
    ['boshqa', null],
    ['', null],
  ])('turi «%s» → %s', (value, kind) => {
    expect(ownerKindOf(value)).toBe(kind);
  });
});

describe('readRestoreFile', () => {
  const A = valid('400000001');
  const B = valid('400000002');

  it("BOM, «;», CRLF: qator raqami (sarlavha — 1), raqam bo'shliqsiz, ustunlar nomi bo'yicha", () => {
    const text = [
      '﻿Karta raqami;Turi;Familiya;Ism;Sinf / lavozim;Verhoeff;Takror;Manba',
      `${A};o'quvchi;Sinovov ; Boʻri;"7-A";to'g'ri;;sinov`,
      `${B.slice(0, 5)} ${B.slice(5)};xodim;Testov;Sinov Namunovich;Direktor;to'g'ri;;sinov`,
      '',
    ].join('\r\n');

    expect(readRestoreFile(text)).toEqual([
      { line: 2, kind: 'STUDENT', number: A, lastName: 'Sinovov', firstName: 'Boʻri', place: '7-A' },
      { line: 3, kind: 'STAFF', number: B, lastName: 'Testov', firstName: 'Sinov Namunovich', place: 'Direktor' },
    ]);
  });

  it("ustunlar tartibi muhim emas; ustun yetishmasa — xato (ma'lumotsiz)", () => {
    const reordered = ['Ism;Familiya;Turi;Sinf / lavozim;Karta raqami', `Boʻri;Sinovov;o'quvchi;7-A;${A}`].join('\n');
    expect(readRestoreFile(reordered)).toEqual([{ line: 2, kind: 'STUDENT', number: A, lastName: 'Sinovov', firstName: 'Boʻri', place: '7-A' }]);

    expect(() => readRestoreFile(['Karta raqami;Turi;Familiya;Sinf / lavozim', `${A};o'quvchi;Sinovov;7-A`].join('\n'))).toThrow("Faylda ustun yo'q: ism");
  });
});

describe('matchOwners', () => {
  const row = (line: number, kind: RestoreFileRow['kind'], lastName: string, firstName: string, place: string): RestoreFileRow => ({
    line,
    kind,
    number: valid(`50000000${line}`),
    lastName,
    firstName,
    place,
  });

  it('kirill fayl ↔ lotin baza, sinf hisobga olinadi; topilmadi, bir nechta mos va turi noma\'lum — egasiz', () => {
    const students = [
      { id: 's1', lastName: 'Sinovov', firstName: 'Boʻri', className: '7-A' },
      { id: 's2', lastName: 'Sinovov', firstName: 'Boʻri', className: '8-B' },
      { id: 's3', lastName: 'Namunova', firstName: 'Oʻgʻiloy', className: '7-A' },
      { id: 's4', lastName: 'Namunova', firstName: "O'g'iloy", className: '7-A' },
    ];
    const staff = [{ id: 't1', fullName: 'Testov Sinov Namunovich' }];
    const rows = [
      row(2, 'STUDENT', 'Синовов', 'Бўри', '7-А'),
      row(3, 'STUDENT', 'SINOVOV', 'bo‘ri', '8b'),
      row(4, 'STUDENT', 'Namunova', 'Ogiloy', '7-A'),
      row(5, 'STUDENT', 'Sinovov', 'Boʻri', '9-V'),
      row(6, 'STAFF', 'Testov', 'Sinov  Namunovich', 'Direktor'),
      row(7, 'STAFF', 'Testov', 'Sinov', 'Direktor'),
      row(8, null, 'Testov', 'Sinov Namunovich', ''),
    ];

    expect(matchOwners(rows, { students, staff })).toEqual({
      matched: [
        { line: 2, kind: 'STUDENT', ownerId: 's1', number: rows[0].number },
        { line: 3, kind: 'STUDENT', ownerId: 's2', number: rows[1].number },
        { line: 6, kind: 'STAFF', ownerId: 't1', number: rows[4].number },
      ],
      unmatched: [
        { line: 4, kind: 'STUDENT', reason: 'AMBIGUOUS' },
        { line: 5, kind: 'STUDENT', reason: 'NOT_FOUND' },
        { line: 7, kind: 'STAFF', reason: 'NOT_FOUND' },
        { line: 8, kind: null, reason: 'UNKNOWN_KIND' },
      ],
    });
  });
});
