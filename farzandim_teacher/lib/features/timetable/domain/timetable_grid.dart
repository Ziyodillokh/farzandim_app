// Haftalik jadval qoralamasi (panel `features/timetable/lib/grid.ts` ko'chirmasi): katakchalar xaritasi `"kun:davr"` →
// qiymat, API ro'yxati bilan almashinuv, kunni nusxalash, tekshiruv va server 400 xatosini kataklarga bog'lash. Hammasi
// sof funksiyalar, xarita o'zgarmas — har o'zgarish yangi xarita qaytaradi.

import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:flutter/foundation.dart';

/// Server chegaralari (`timetable.schemas.ts`).
const int subjectMaxLength = 60;
const int roomMaxLength = 20;
const int teacherNameMaxLength = 80;

/// Bitta katak. [teacherStaffId] — tanlangan (qo'lda bog'langan) o'qituvchi; `''` — tanlanmagan (server dars
/// yuklamasidan o'zi aniqlaydi). [teacherName] — ko'rsatiladigan ism (import qilingan jadvalda — erkin matn).
@immutable
final class CellValue {
  const CellValue({this.subject = '', this.room = '', this.teacherName = '', this.teacherStaffId = ''});

  final String subject;
  final String room;
  final String teacherName;
  final String teacherStaffId;

  CellValue get trimmed => CellValue(
    subject: subject.trim(),
    room: room.trim(),
    teacherName: teacherName.trim(),
    teacherStaffId: teacherStaffId.trim(),
  );

  bool get isEmpty =>
      subject.trim().isEmpty && room.trim().isEmpty && teacherName.trim().isEmpty && teacherStaffId.trim().isEmpty;

  @override
  bool operator ==(Object other) =>
      other is CellValue &&
      other.subject == subject &&
      other.room == room &&
      other.teacherName == teacherName &&
      other.teacherStaffId == teacherStaffId;

  @override
  int get hashCode => Object.hash(subject, room, teacherName, teacherStaffId);
}

/// Faqat to'ldirilgan kataklar; kalit — [cellKey].
typedef Grid = Map<String, CellValue>;

String cellKey(int weekday, int periodNo) => '$weekday:$periodNo';

/// `"3:2"` → (3, 2); buzuq kalit — `null`.
({int weekday, int periodNo})? parseCellKey(String key) {
  final parts = key.split(':');
  if (parts.length != 2) return null;
  final weekday = int.tryParse(parts[0]);
  final periodNo = int.tryParse(parts[1]);
  return weekday == null || periodNo == null ? null : (weekday: weekday, periodNo: periodNo);
}

/// Saqlangan darslar → to'r. Faqat smena kunlari va DARS davrlaridagilar (ko'rinmaydiganlari saqlashda tushib qoladi —
/// aks holda qoralama serverdagidan abadiy farq qilardi). O'qituvchi: faqat qo'lda bog'langani tanlangan hisoblanadi.
Grid gridOf(ClassTimetable timetable) {
  final shift = timetable.shift;
  final periods = shift.periodNos.toSet();
  final grid = <String, CellValue>{};
  for (final lesson in timetable.lessons) {
    if (!shift.weekdays.contains(lesson.weekday) || !periods.contains(lesson.periodNo)) continue;
    final teacher = lesson.teacher;
    final value = CellValue(
      subject: lesson.subject,
      room: lesson.room ?? '',
      teacherName: lesson.teacherName ?? '',
      teacherStaffId: teacher != null && teacher.pinned ? teacher.staffId : '',
    ).trimmed;
    if (!value.isEmpty) grid[cellKey(lesson.weekday, lesson.periodNo)] = value;
  }
  return Map.unmodifiable(grid);
}

/// Yuborilgan dars (xato indeksini katakka bog'lash uchun).
typedef SentSlot = ({int weekday, int periodNo});

/// To'r → `PUT` tanasining `lessons` ro'yxati (kun, davr tartibida) va har qatorning katagi. O'qituvchi doim aniq:
/// tanlangan — id, tanlanmagan — `null` (avtomatik). Bo'sh xona / ism yuborilmaydi.
({List<Map<String, Object?>> lessons, List<SentSlot> slots}) lessonsPayload(Grid grid, ShiftInfo shift) {
  final lessons = <Map<String, Object?>>[];
  final slots = <SentSlot>[];
  for (final weekday in shift.weekdays) {
    for (final periodNo in shift.periodNos) {
      final cell = grid[cellKey(weekday, periodNo)]?.trimmed;
      if (cell == null || cell.subject.isEmpty) continue;
      lessons.add({
        'weekday': weekday,
        'periodNo': periodNo,
        'subject': cell.subject,
        if (cell.room.isNotEmpty) 'room': cell.room,
        if (cell.teacherName.isNotEmpty) 'teacherName': cell.teacherName,
        'teacherStaffId': cell.teacherStaffId.isEmpty ? null : cell.teacherStaffId,
      });
      slots.add((weekday: weekday, periodNo: periodNo));
    }
  }
  return (lessons: List.unmodifiable(lessons), slots: List.unmodifiable(slots));
}

/// Katakni qo'yish; `null` yoki bo'sh qiymat — katak tozalanadi.
Grid setCell(Grid grid, int weekday, int periodNo, CellValue? value) {
  final key = cellKey(weekday, periodNo);
  final next = value?.trimmed;
  return Map.unmodifiable({
    for (final entry in grid.entries)
      if (entry.key != key) entry.key: entry.value,
    if (next != null && !next.isEmpty) key: next,
  });
}

/// Kunni nusxalash: [to] kuni [from] kuni bilan butunlay almashadi (manbada bo'sh davr maqsadda ham bo'shaydi).
Grid copyDay(Grid grid, {required int from, required int to, required List<int> periodNos}) {
  if (from == to) return grid;
  final next = <String, CellValue>{...grid};
  for (final no in periodNos) {
    final source = grid[cellKey(from, no)];
    if (source == null) {
      next.remove(cellKey(to, no));
    } else {
      next[cellKey(to, no)] = source;
    }
  }
  return Map.unmodifiable(next);
}

/// Nusxalashda ustiga yoziladigan (yo'qoladigan) to'ldirilgan kataklar soni.
int overwriteCount(Grid grid, {required int from, required int to, required List<int> periodNos}) {
  if (from == to) return 0;
  return periodNos.where((no) {
    final existing = grid[cellKey(to, no)];
    return existing != null && existing != grid[cellKey(from, no)];
  }).length;
}

/// Kunda nechta dars bor.
int lessonsOnDay(Grid grid, int weekday, List<int> periodNos) =>
    periodNos.where((no) => grid.containsKey(cellKey(weekday, no))).length;

/// Ikki to'r orasida farq qiladigan kataklar.
Set<String> changedCells(Grid saved, Grid draft) => {
  for (final key in {...saved.keys, ...draft.keys})
    if (saved[key] != draft[key]) key,
};

// ─── Tekshiruv ───────────────────────────────────────────────────────

enum CellError {
  subjectRequired,
  subjectTooShort,
  subjectTooLong,

  /// Maktab fanlari soni chegarasi (yangi fan avtomatik qo'shilmadi).
  subjectLimit,
  roomTooLong,
  teacherTooLong,
  teacherInvalid,
  duplicate,
  invalidSlot,
  invalid,
}

/// Bo'sh emas, lekin fani yo'q yoki chegaradan uzun — xato.
CellError? validateCell(CellValue? value) {
  if (value == null || value.isEmpty) return null;
  final cell = value.trimmed;
  if (cell.subject.isEmpty) return CellError.subjectRequired;
  if (cell.subject.length > subjectMaxLength) return CellError.subjectTooLong;
  if (cell.room.length > roomMaxLength) return CellError.roomTooLong;
  if (cell.teacherName.length > teacherNameMaxLength) return CellError.teacherTooLong;
  return null;
}

/// Smena kataklari tekshiruvi: kalit → xato.
Map<String, CellError> validateGrid(Grid grid, ShiftInfo shift) => {
  for (final weekday in shift.weekdays)
    for (final periodNo in shift.periodNos) cellKey(weekday, periodNo): ?validateCell(grid[cellKey(weekday, periodNo)]),
};

/// Server xatosi kataklarga: `cells` — katak → xato; `hasUnmapped` — biror bo'lak katakka bog'lanmadi (umumiy xabar).
typedef SaveErrors = ({Map<String, CellError> cells, bool hasUnmapped});

final _lessonIndex = RegExp(r'lessons?(?:\.|\[)(\d+)\]?', caseSensitive: false);

CellError _kindOf(String segment) {
  final text = segment.toLowerCase();
  if (text.contains('duplicate')) return CellError.duplicate;
  if (text.contains('teacher')) return text.contains('toolong') ? CellError.teacherTooLong : CellError.teacherInvalid;
  if (text.contains('period') || text.contains('weekday')) return CellError.invalidSlot;
  if (text.contains('room')) return CellError.roomTooLong;
  if (text.contains('limit')) return CellError.subjectLimit;
  if (text.contains('subject')) {
    if (text.contains('required')) return CellError.subjectRequired;
    return text.contains('tooshort') ? CellError.subjectTooShort : CellError.subjectTooLong;
  }
  return CellError.invalid;
}

/// 400 xabari (`lessons.3.subject: errors.form.required`; bir nechtasi `; ` bilan) → kataklar. Indeks yuborilgan
/// ro'yxatdagi tartib ([sent]).
SaveErrors mapSaveError(String message, List<SentSlot> sent) {
  final cells = <String, CellError>{};
  var unmapped = false;
  for (final segment in message.split(';').map((part) => part.trim()).where((part) => part.isNotEmpty)) {
    final index = _lessonIndex.firstMatch(segment);
    final slot = index == null ? null : sent.elementAtOrNull(int.parse(index.group(1)!));
    if (slot == null) {
      unmapped = true;
      continue;
    }
    cells.putIfAbsent(cellKey(slot.weekday, slot.periodNo), () => _kindOf(segment));
  }
  return (cells: Map.unmodifiable(cells), hasUnmapped: unmapped || cells.isEmpty);
}
