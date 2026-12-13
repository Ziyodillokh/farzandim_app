import {
  normalizeStaffPhone,
  parseStaffImportRows,
  parseStaffRole,
  splitClassNames,
  StaffImportClass,
} from './staff-import';

const CLASSES: ReadonlyMap<string, StaffImportClass> = new Map([
  ['6-B', { id: 'c6b', name: '6-B', hasHomeroom: false }],
  ['7-A', { id: 'c7a', name: '7-A', hasHomeroom: false }],
  ['9-A', { id: 'c9a', name: '9-A', hasHomeroom: true }],
]);

/** [F.I.Sh., Telefon, Rol, Fan, Sinflar, Lavozim, Email] */
const row = (over: Partial<Record<'name' | 'phone' | 'role' | 'subject' | 'classes' | 'position' | 'email', string>> = {}) => [
  over.name ?? 'Tosheva Malika Karimovna',
  over.phone ?? '+998 91 234 56 78',
  over.role ?? 'Oʻqituvchi',
  over.subject ?? 'Matematika',
  over.classes ?? '6-B, 7a',
  over.position ?? '',
  over.email ?? '',
];

const parse = (rows: string[][], existingPhones: string[] = []) =>
  parseStaffImportRows(rows, { classes: CLASSES, existingPhones: new Set(existingPhones) });

describe('staff import', () => {
  it.each([
    ['901234567', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['+998 90 123-45-67', '+998901234567'],
    ['(90) 123 45 67', '+998901234567'],
    ['123', '123'],
    ['', ''],
  ])('telefon %s → %s', (input, expected) => {
    expect(normalizeStaffPhone(input)).toBe(expected);
  });

  it.each([
    ["O'qituvchi", 'TEACHER'],
    ['oʻqituvchi', 'TEACHER'],
    ['Oqituvchi', 'TEACHER'],
    ['Учитель', 'TEACHER'],
    ['', 'TEACHER'],
    ['Sinf rahbari', 'HOMEROOM'],
    ['Классный руководитель', 'HOMEROOM'],
    ['Navbatchi', 'DUTY'],
    ['Administrator', 'ADMIN'],
    ["Direktor o'rinbosari", 'ADMIN'],
    ["O'rinbosar", 'ADMIN'],
    ['Zavuch', 'ACADEMIC_DEPUTY'],
    ['Завуч', 'ACADEMIC_DEPUTY'],
    ["O'quv ishlari bo'yicha direktor o'rinbosari", 'ACADEMIC_DEPUTY'],
    ['Oʻquv ishlari boʻyicha direktor oʻrinbosari', 'ACADEMIC_DEPUTY'],
    ['Oquv ishlari boyicha direktor orinbosari', 'ACADEMIC_DEPUTY'],
    ['Заместитель директора по учебной работе', 'ACADEMIC_DEPUTY'],
    ['Direktor', 'NOT_ALLOWED'],
    ['Psixolog', 'NOT_ALLOWED'],
    ['Oshpaz', null],
  ])('rol %s → %s', (input, expected) => {
    expect(parseStaffRole(input)).toBe(expected);
  });

  it('sinflar vergul, nuqtali vergul yoki bo\'shliq bilan ajraladi', () => {
    expect(splitClassNames('6-B, 7a; 9 A')).toEqual(['6-B', '7a', '9 A']);
    expect(splitClassNames('6-B 7-A')).toEqual(['6-B', '7-A']);
    expect(splitClassNames('  ')).toEqual([]);
  });

  it('yaroqli o\'qituvchi: sinflar topiladi, telefon va lavozim to\'ldiriladi', () => {
    const { candidates, skipped } = parse([row()]);
    expect(skipped).toEqual([]);
    expect(candidates).toEqual([
      {
        row: 1,
        classNames: ['6-B', '7-A'],
        data: {
          fullName: 'Tosheva Malika Karimovna',
          position: "Matematika o'qituvchisi",
          role: 'TEACHER',
          phone: '+998 91 234 56 78',
          email: '',
          classIds: ['c6b', 'c7a'],
          active: true,
        },
      },
    ]);
  });

  it('lavozim berilsa — o\'zi; fan ham bo\'lmasa — rol nomi; navbatchida sinflar e\'tiborsiz', () => {
    const { candidates } = parse([
      row({ role: 'Administrator', subject: '', classes: '', position: 'Direktor oʻrinbosari', phone: '911111111' }),
      row({ role: 'Navbatchi', subject: '', classes: '6-B', phone: '912222222' }),
    ]);
    expect(candidates.map((c) => [c.data.role, c.data.position, c.data.classIds])).toEqual([
      ['ADMIN', 'Direktor oʻrinbosari', []],
      ['DUTY', 'Navbatchi', []],
    ]);
  });

  it('lavozim fan / rol yozilgan tilda tuziladi', () => {
    const { candidates } = parse([
      row({ subject: 'Математика', phone: '914444441' }),
      row({ subject: 'Ўзбек тили', phone: '914444442' }),
      row({ role: 'учитель', subject: '', classes: '', phone: '914444443' }),
    ]);
    expect(candidates.map((c) => c.data.position)).toEqual(['Учитель (математика)', 'Ўзбек тили ўқитувчиси', 'Учитель']);
  });

  it('xatolar sababi bilan; bo\'sh qatorlar jim o\'tkaziladi', () => {
    const { candidates, skipped } = parse(
      [
        row({ name: '' }),
        row({ phone: '12345' }),
        row({ role: 'Direktor', phone: '911000001' }),
        row({ role: 'Oshpaz', phone: '911000002' }),
        row({ classes: '6-B, 8-Z', phone: '911000003' }),
        row({ role: 'Sinf rahbari', classes: '', phone: '911000004' }),
        row({ role: 'Sinf rahbari', classes: '9-A', phone: '911000005' }),
        row({ email: 'not-an-email', phone: '911000006' }),
        ['', ' ', '', '', '', '', ''],
        row({ phone: '+998 90 000 00 01' }),
        row({ phone: '911000007' }),
      ],
      ['+998911000007'],
    );
    expect(candidates).toEqual([]);
    expect(skipped).toEqual([
      { row: 1, reason: 'fullName' },
      { row: 2, reason: 'phone', value: '12345' },
      { row: 3, reason: 'roleNotAllowed', value: 'Direktor' },
      { row: 4, reason: 'role', value: 'Oshpaz' },
      { row: 5, reason: 'class', value: '8-Z' },
      { row: 6, reason: 'classesRequired' },
      { row: 7, reason: 'homeroomTaken', value: '9-A' },
      { row: 8, reason: 'email', value: 'not-an-email' },
      { row: 10, reason: 'example' },
      { row: 11, reason: 'exists', value: '+998 91 100 00 07' },
    ]);
  });

  it('fayl ichidagi takrorlar: bir telefon va bir sinfga ikki rahbar', () => {
    const { candidates, skipped } = parse([
      row({ role: 'Sinf rahbari', classes: '6-B' }),
      row({ name: 'Boshqa Odam', role: 'Oʻqituvchi', classes: '7-A' }),
      row({ name: 'Uchinchi Odam', role: 'Sinf rahbari', classes: '6b', phone: '913333333' }),
    ]);
    expect(candidates.map((c) => c.row)).toEqual([1]);
    expect(skipped).toEqual([
      { row: 2, reason: 'duplicatePhone', value: '+998 91 234 56 78' },
      { row: 3, reason: 'homeroomTaken', value: '6-B' },
    ]);
  });
});
