/**
 * Xodimlar namunasi (XLSX) matni — panel tiliga qarab. Misol qatorlari telefoni soxta
 * (`+998 90 000 00 0X`, `EXAMPLE_PHONES`): to'ldirilmay qolsa ham import qilinmaydi.
 */
import type { Locale } from '@/i18n/translate';
import type { TemplateText } from './import-file';

const UZ: TemplateText = {
  fileName: 'parvoz-xodimlar-namuna',
  sheet: 'Xodimlar',
  guideSheet: "Ko'rsatma",
  headers: { fullName: 'F.I.Sh.', phone: 'Telefon', role: 'Rol', subject: 'Fan', classes: 'Sinflar', position: 'Lavozim', email: 'Email' },
  examples: [
    ['Tosheva Malika Karimovna', '+998 90 000 00 01', 'Sinf rahbari', 'Matematika', '6-B', '', ''],
    ['Nazarova Saida Olimovna', '+998 90 000 00 02', "O'qituvchi", 'Ingliz tili', '8-A, 9-B', '', ''],
    ['Xolmatov Bobur Anvarovich', '+998 90 000 00 03', 'Navbatchi', '', '', '', ''],
    ['Raximov Jasur Baxtiyorovich', '+998 90 000 00 04', 'Administrator', '', '', "Direktor o'rinbosari", ''],
  ],
  guideHeader: ['Ustun', 'Majburiymi', 'Nima yoziladi', 'Misol'],
  guideRows: [
    ['F.I.Sh.', 'Ha', 'Familiya, ism, otasining ismi', 'Tosheva Malika Karimovna'],
    ['Telefon', 'Ha', '+998 bilan yoki 9 raqam. Bir telefon — bir xodim', '+998 90 123 45 67'],
    ['Rol', "Yo'q", "O'qituvchi, Sinf rahbari, Navbatchi yoki Administrator. Bo'sh — O'qituvchi", 'Sinf rahbari'],
    ['Fan', "Yo'q", "O'qitadigan fani — lavozim shundan tuziladi", 'Matematika'],
    ['Sinflar', 'Sinf rahbariga — ha', "Vergul bilan. Sinf rahbari — o'z sinfi; o'qituvchi — dars beradigan sinflari", '6-B, 7-A'],
    ['Lavozim', "Yo'q", "Bo'sh bo'lsa: «Fan o'qituvchisi» yoki rol nomi", "Matematika o'qituvchisi"],
    ['Email', "Yo'q", '', ''],
    ['', '', '', ''],
    ['Eslatma', '', "Misol qatorlarini o'chirib, o'z xodimlaringizni yozing (+998 90 000 00 0X qatorlari baribir qo'shilmaydi)", ''],
    ['', '', "Direktor va psixolog bu fayl orqali qo'shilmaydi — «Xodim qo'shish» tugmasi bilan", ''],
    ['', '', "Bazada bor telefon o'tkazib yuboriladi — faylni qayta yuklash xavfsiz", ''],
    ['', '', "Rahbari bor sinfga yangi sinf rahbari qo'yilmaydi", ''],
  ],
  classesTitle: 'Maktabingiz sinflari',
  classesNone: "Hali sinf yo'q — avval «Sinflar» bo'limida yarating",
  homeroomOf: (name) => `Rahbari: ${name}`,
  homeroomFree: "Rahbari yo'q",
};

const RU: TemplateText = {
  fileName: 'parvoz-sotrudniki-obrazec',
  sheet: 'Сотрудники',
  guideSheet: 'Инструкция',
  headers: { fullName: 'ФИО', phone: 'Телефон', role: 'Роль', subject: 'Предмет', classes: 'Классы', position: 'Должность', email: 'Email' },
  examples: [
    ['Тошева Малика Каримовна', '+998 90 000 00 01', 'Классный руководитель', 'Математика', '6-B', '', ''],
    ['Назарова Саида Олимовна', '+998 90 000 00 02', 'Учитель', 'Английский язык', '8-A, 9-B', '', ''],
    ['Холматов Бобур Анварович', '+998 90 000 00 03', 'Дежурный', '', '', '', ''],
    ['Рахимов Жасур Бахтиёрович', '+998 90 000 00 04', 'Администратор', '', '', 'Заместитель директора', ''],
  ],
  guideHeader: ['Столбец', 'Обязательно', 'Что писать', 'Пример'],
  guideRows: [
    ['ФИО', 'Да', 'Фамилия, имя, отчество', 'Тошева Малика Каримовна'],
    ['Телефон', 'Да', 'С +998 или 9 цифр. Один телефон — один сотрудник', '+998 90 123 45 67'],
    ['Роль', 'Нет', 'Учитель, Классный руководитель, Дежурный или Администратор. Пусто — Учитель', 'Классный руководитель'],
    ['Предмет', 'Нет', 'Предмет, который ведёт, — из него составляется должность', 'Математика'],
    ['Классы', 'Для кл. руководителя — да', 'Через запятую. Кл. руководитель — свой класс; учитель — классы, где ведёт уроки', '6-B, 7-A'],
    ['Должность', 'Нет', 'Если пусто: «учитель предмета» или название роли', 'Учитель математики'],
    ['Email', 'Нет', '', ''],
    ['', '', '', ''],
    ['Важно', '', 'Удалите строки-примеры и впишите своих сотрудников (строки +998 90 000 00 0X всё равно не добавятся)', ''],
    ['', '', 'Директор и психолог через файл не добавляются — кнопкой «Добавить сотрудника»', ''],
    ['', '', 'Телефон, который уже есть в базе, пропускается — повторная загрузка безопасна', ''],
    ['', '', 'Классу, у которого есть руководитель, новый не назначается', ''],
  ],
  classesTitle: 'Классы вашей школы',
  classesNone: 'Классов пока нет — сначала создайте их в разделе «Классы»',
  homeroomOf: (name) => `Руководитель: ${name}`,
  homeroomFree: 'Нет руководителя',
};

export const STAFF_TEMPLATE_TEXT: Record<Locale, TemplateText> = { uz: UZ, ru: RU };
