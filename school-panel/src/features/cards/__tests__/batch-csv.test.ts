import { describe, expect, it } from 'vitest';

import type { CardReservation } from '@/data/contracts';
import { toCsv } from '@/lib/csv';
import { formatIssuedDate, printRows, printTemplateColumns, splitStudentName } from '../batch-csv';

const reservation = (number: string, studentName: string): CardReservation => ({
  id: `r-${number}`,
  number,
  studentId: `s-${number}`,
  studentName,
  studentCode: 'P-6176',
  classId: 'c-1',
  className: '1-A',
  createdAt: '2026-11-20T08:00:00.000Z',
});

describe('splitStudentName', () => {
  it('«Familiya Ism» → katta harflarda ajratadi', () => {
    expect(splitStudentName('Alimjonov Muhammadaziz')).toEqual({ familiya: 'ALIMJONOV', ism: 'MUHAMMADAZIZ' });
    expect(splitStudentName("  To'xtamurodova   Zilola ")).toEqual({ familiya: "TO'XTAMURODOVA", ism: 'ZILOLA' });
  });

  it("otasining ismini tashlab yuboradi, ikki so'zli ismni saqlaydi", () => {
    expect(splitStudentName("Karimov Aziz Akmal o'g'li")).toEqual({ familiya: 'KARIMOV', ism: 'AZIZ' });
    expect(splitStudentName('Karimova Aziza Akmal qizi')).toEqual({ familiya: 'KARIMOVA', ism: 'AZIZA' });
    expect(splitStudentName('Ivanov Pyotr Sergeyevich')).toEqual({ familiya: 'IVANOV', ism: 'PYOTR' });
    expect(splitStudentName('Xalilov Abu bakr')).toEqual({ familiya: 'XALILOV', ism: 'ABU BAKR' });
  });

  it("bitta so'z — ism, bo'sh satr — bo'sh", () => {
    expect(splitStudentName('Diana')).toEqual({ familiya: '', ism: 'DIANA' });
    expect(splitStudentName('   ')).toEqual({ familiya: '', ism: '' });
  });
});

describe('formatIssuedDate', () => {
  it("ISO sanani KK.OO.YYYY ga o'giradi, noto'g'risini bo'sh qaytaradi", () => {
    expect(formatIssuedDate('2026-11-24')).toBe('24.11.2026');
    expect(formatIssuedDate('')).toBe('');
    expect(formatIssuedDate('24.11.2026')).toBe('');
  });
});

describe('bosmaxona shabloni', () => {
  it('ustunlar shablondagidek, tartib raqami 1 dan, sana har qatorda', () => {
    const items = [reservation('5977014364', 'Alimjonov Muhammadaziz'), reservation('9142375791', 'Arabboyeva Parizoda')];
    const csv = toCsv(printRows(items), printTemplateColumns('2026-11-24')).replace(/^﻿/, '');
    expect(csv.split('\r\n')).toEqual([
      '№;STUDENT ID;Ism;Familiya;Berilgan sana',
      '1;5977014364;MUHAMMADAZIZ;ALIMJONOV;24.11.2026',
      '2;9142375791;PARIZODA;ARABBOYEVA;24.11.2026',
    ]);
  });
});
