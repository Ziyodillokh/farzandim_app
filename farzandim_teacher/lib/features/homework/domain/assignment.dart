// Uy ishi topshiriqlari (TZ U20, U21): «Mening topshiriqlarim» qatori va yangi / tahrir so'rovlari. Shakl —
// docs/USTOZ-AUTH-API.md «Uy ishi». Muddat — maktab kuni (`YYYY-MM-DD`, Toshkent), vaqtsiz.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

abstract final class HomeworkErrorCode {
  /// 1–4-sinflarga maktab yozma uy ishini yoqmagan — ilova «Berish» tugmasini ko'rsatmaydi.
  static const primaryHomeworkOff = 'PRIMARY_HOMEWORK_OFF';
}

/// Telefondan faqat yozma uy ishi beriladi (o'quvchi daftarni suratga oladi).
const writtenMaterialId = 'written';
const _writtenKind = 'WRITTEN';

/// Maktab kuni: `2026-12-10`.
String isoDay(DateTime day) =>
    '${day.year.toString().padLeft(4, '0')}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}';

/// `YYYY-MM-DD` → mahalliy yarim tun (vaqt qismi tashlanadi).
DateTime? optionalSchoolDay(Map<String, Object?> json, String key) {
  final value = json.optionalDateTime(key);
  return value == null ? null : DateTime(value.year, value.month, value.day);
}

@immutable
final class SubmissionCounts {
  const SubmissionCounts({required this.submitted, required this.accepted, required this.returned});

  factory SubmissionCounts.fromJson(Map<String, Object?> json) => SubmissionCounts(
    submitted: json.requireInt('submitted'),
    accepted: json.requireInt('accepted'),
    returned: json.requireInt('returned'),
  );

  /// Tekshirishni kutayotganlar.
  final int submitted;
  final int accepted;
  final int returned;

  /// Topshirganlar (tekshirilgan-tekshirilmaganidan qat'i nazar).
  int get handedIn => submitted + accepted + returned;

  @override
  bool operator ==(Object other) =>
      other is SubmissionCounts &&
      other.submitted == submitted &&
      other.accepted == accepted &&
      other.returned == returned;

  @override
  int get hashCode => Object.hash(submitted, accepted, returned);
}

@immutable
final class MyAssignment {
  const MyAssignment({
    required this.id,
    required this.materialKind,
    required this.classIds,
    required this.classNames,
    required this.createdAt,
    required this.counts,
    this.title,
    this.subjectKey,
    this.dueDate,
    this.note,
    this.estimatedMinutes,
  });

  factory MyAssignment.fromJson(Map<String, Object?> json) => MyAssignment(
    id: json.requireString('id'),
    materialKind: json.requireString('materialKind'),
    title: json.optionalString('title'),
    subjectKey: json.optionalString('subjectKey'),
    classIds: json.stringList('classIds'),
    classNames: json.stringList('classNames'),
    dueDate: optionalSchoolDay(json, 'dueDate'),
    note: json.optionalString('note'),
    estimatedMinutes: json.optionalInt('estimatedMinutes'),
    createdAt: json.requireDateTime('createdAt'),
    counts: SubmissionCounts.fromJson(json.requireObject('counts')),
  );

  final String id;
  final String materialKind;

  /// Yozma vazifada — o'qituvchi sarlavhasi; katalog materialida bo'lmasligi mumkin.
  final String? title;
  final String? subjectKey;
  final List<String> classIds;
  final List<String> classNames;
  final DateTime? dueDate;
  final String? note;
  final int? estimatedMinutes;
  final DateTime createdAt;
  final SubmissionCounts counts;

  /// Rasm bilan tekshiriladigan yozma vazifa (topshiriqlar ro'yxati faqat shunda).
  bool get isWritten => materialKind == _writtenKind;
}

@immutable
final class AssignmentPage {
  const AssignmentPage({required this.items, required this.page, required this.pageSize, required this.total});

  factory AssignmentPage.fromJson(Map<String, Object?> json) => AssignmentPage(
    items: json.requireList('items', MyAssignment.fromJson),
    page: json.requireInt('page'),
    pageSize: json.requireInt('pageSize'),
    total: json.requireInt('total'),
  );

  final List<MyAssignment> items;
  final int page;
  final int pageSize;
  final int total;

  bool get hasMore => pageSize > 0 && page * pageSize < total;
}

/// Yangi yozma uy ishi. [subjectKey] — o'qituvchining shu sinfdagi dars yuklamasidan; [dueDate] berilmasa — server shu
/// fanning keyingi darsini qo'yadi.
@immutable
final class NewAssignment {
  const NewAssignment({
    required this.title,
    required this.classIds,
    required this.subjectKey,
    this.dueDate,
    this.note,
    this.estimatedMinutes,
  });

  final String title;
  final List<String> classIds;
  final String subjectKey;
  final DateTime? dueDate;
  final String? note;
  final int? estimatedMinutes;

  Map<String, Object?> toJson() {
    final note = this.note?.trim() ?? '';
    return {
      'materialId': writtenMaterialId,
      'title': title.trim(),
      'classIds': classIds,
      'subjectKey': subjectKey,
      if (dueDate case final due?) 'dueDate': isoDay(due),
      if (note.isNotEmpty) 'note': note,
      'estimatedMinutes': ?estimatedMinutes,
    };
  }
}

/// Berilgan uy ishi: server qo'ygan muddat bilan.
typedef CreatedAssignment = ({String id, DateTime dueDate});

CreatedAssignment createdAssignmentFromJson(Map<String, Object?> json) => (
  id: json.requireString('id'),
  dueDate: optionalSchoolDay(json, 'dueDate') ?? (throw const ProtocolFailure('dueDate: day expected')),
);

/// Tahrir (TZ U21): faqat berilgan maydonlar yuboriladi; [clearEstimatedMinutes] — vaqtni olib tashlash.
@immutable
final class AssignmentPatch {
  const AssignmentPatch({
    this.title,
    this.note,
    this.dueDate,
    this.estimatedMinutes,
    this.clearEstimatedMinutes = false,
  });

  final String? title;
  final String? note;
  final DateTime? dueDate;
  final int? estimatedMinutes;
  final bool clearEstimatedMinutes;

  bool get isEmpty => toJson().isEmpty;

  Map<String, Object?> toJson() => {
    if (title case final title?) 'title': title.trim(),
    if (note case final note?) 'note': note.trim(),
    if (dueDate case final due?) 'dueDate': isoDay(due),
    if (clearEstimatedMinutes) 'estimatedMinutes': null else 'estimatedMinutes': ?estimatedMinutes,
  };
}
