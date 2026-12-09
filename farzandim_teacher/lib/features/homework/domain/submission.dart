// O'quvchilar ishlari va tekshirish (TZ U22, U23): `GET /learning/assignments/:id/submissions` varag'i va
// `POST /learning/submissions/:id/review`. Rasmlar — server bergan imzolangan proksi havolasi (vaqtinchalik; saqlanmaydi).

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum SubmissionStatus {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  submitted('SUBMITTED'),
  accepted('ACCEPTED'),
  returned('RETURNED');
  // dart format on

  const SubmissionStatus(this.wire);

  final String wire;

  static SubmissionStatus parse(String value) =>
      values.firstWhere((s) => s.wire == value, orElse: () => throw ProtocolFailure('submission status: $value'));
}

/// O'quvchi tekshiruvdan oldin qayta yuborgan — eski rasmlar baholanmadi (server `409`); varaq qayta yuklanadi.
bool isResubmitted(ApiFailure failure) => failure is RequestFailure && failure.statusCode == 409;

/// Qaytarish sababi o'quvchiga ko'rinadi (server: ≤ 500 belgi).
const reviewNoteMax = 500;

@immutable
final class HomeworkPhoto {
  const HomeworkPhoto({required this.id, required this.url, required this.position});

  factory HomeworkPhoto.fromJson(Map<String, Object?> json) => HomeworkPhoto(
    id: json.requireString('id'),
    url: Uri.tryParse(json.requireString('url')) ?? (throw const ProtocolFailure('photo url')),
    position: json.requireInt('position'),
  );

  final String id;
  final Uri url;
  final int position;
}

@immutable
final class Submission {
  const Submission({
    required this.id,
    required this.status,
    required this.submittedAt,
    required this.photos,
    this.comment,
    this.reviewedAt,
    this.reviewNote,
  });

  factory Submission.fromJson(Map<String, Object?> json) {
    final photos = json.requireList('photos', HomeworkPhoto.fromJson).toList()
      ..sort((a, b) => a.position.compareTo(b.position));
    return Submission(
      id: json.requireString('id'),
      status: SubmissionStatus.parse(json.requireString('status')),
      comment: json.optionalString('comment'),
      submittedAt: json.requireDateTime('submittedAt'),
      reviewedAt: json.optionalDateTime('reviewedAt'),
      reviewNote: json.optionalString('reviewNote'),
      photos: List.unmodifiable(photos),
    );
  }

  final String id;
  final SubmissionStatus status;
  final String? comment;
  final DateTime submittedAt;
  final DateTime? reviewedAt;
  final String? reviewNote;
  final List<HomeworkPhoto> photos;

  bool get awaitsReview => status == SubmissionStatus.submitted;
}

@immutable
final class StudentWork {
  const StudentWork({required this.studentId, required this.name, required this.className, this.submission});

  factory StudentWork.fromJson(Map<String, Object?> json) {
    final submission = json['submission'];
    return StudentWork(
      studentId: json.requireString('studentId'),
      name: json.requireString('name'),
      className: json.optionalString('className') ?? '',
      submission: submission == null ? null : Submission.fromJson(jsonObject(submission, 'submission')),
    );
  }

  final String studentId;
  final String name;
  final String className;

  /// `null` — topshirmagan.
  final Submission? submission;

  StudentWork withSubmission(Submission next) =>
      StudentWork(studentId: studentId, name: name, className: className, submission: next);
}

@immutable
final class SheetCounts {
  const SheetCounts({
    required this.total,
    required this.submitted,
    required this.accepted,
    required this.returned,
    required this.missing,
  });

  factory SheetCounts.of(Iterable<StudentWork> students) {
    int count(SubmissionStatus? status) => students.where((s) => s.submission?.status == status).length;
    return SheetCounts(
      total: students.length,
      submitted: count(SubmissionStatus.submitted),
      accepted: count(SubmissionStatus.accepted),
      returned: count(SubmissionStatus.returned),
      missing: count(null),
    );
  }

  final int total;
  final int submitted;
  final int accepted;
  final int returned;
  final int missing;
}

/// Bitta topshiriq bo'yicha o'quvchilar ishlari (sinf → familiya tartibida).
@immutable
final class SubmissionSheet {
  const SubmissionSheet({
    required this.assignmentId,
    required this.canReview,
    required this.students,
    this.title,
    this.dueDate,
    this.note,
  });

  factory SubmissionSheet.fromJson(Map<String, Object?> json) {
    final assignment = json.requireObject('assignment');
    final due = assignment.optionalDateTime('dueDate');
    return SubmissionSheet(
      assignmentId: assignment.requireString('id'),
      title: assignment.optionalString('title'),
      dueDate: due == null ? null : DateTime(due.year, due.month, due.day),
      note: assignment.optionalString('note'),
      canReview: json['canReview'] == true,
      students: json.requireList('students', StudentWork.fromJson),
    );
  }

  final String assignmentId;
  final String? title;
  final DateTime? dueDate;
  final String? note;

  /// Tekshirish — faqat muallif (telefonda boshqa holat kelmaydi, lekin server so'zi oxirgi).
  final bool canReview;
  final List<StudentWork> students;

  /// Har doim ro'yxatdan hisoblanadi — tekshirilgandan keyin ham to'g'ri qoladi.
  SheetCounts get counts => SheetCounts.of(students);

  /// Tekshiruv natijasi bilan yangi varaq (o'zgarmas nusxa).
  SubmissionSheet withReviewed(Submission reviewed) => SubmissionSheet(
    assignmentId: assignmentId,
    title: title,
    dueDate: dueDate,
    note: note,
    canReview: canReview,
    students: List.unmodifiable([
      for (final student in students)
        student.submission?.id == reviewed.id ? student.withSubmission(reviewed) : student,
    ]),
  );

  /// «Qabul» dan keyin keyingisi o'zi ochiladi (TZ U22): [afterStudentId] dan keyingi tekshirilmagan ish, bo'lmasa —
  /// boshidan birinchisi.
  StudentWork? nextToReview({String? afterStudentId}) {
    bool pending(StudentWork s) => s.submission?.awaitsReview ?? false;
    final start = afterStudentId == null ? -1 : students.indexWhere((s) => s.studentId == afterStudentId);
    return students.skip(start + 1).where(pending).firstOrNull ?? students.where(pending).firstOrNull;
  }
}

/// Tekshirish qarori: qaytarishda sabab majburiy (o'quvchi nimani tuzatishni bilishi kerak).
@immutable
final class ReviewDecision {
  const ReviewDecision._(this.status, this.note);

  factory ReviewDecision.accept() => const ReviewDecision._(SubmissionStatus.accepted, null);

  factory ReviewDecision.returned(String reason) {
    final note = reason.trim();
    if (note.isEmpty) throw ArgumentError.value(reason, 'reason', 'Qaytarish sababi majburiy');
    if (note.length > reviewNoteMax) {
      throw ArgumentError.value(reason, 'reason', 'Sabab $reviewNoteMax belgidan oshmasin');
    }
    return ReviewDecision._(SubmissionStatus.returned, note);
  }

  final SubmissionStatus status;
  final String? note;

  Map<String, Object?> toJson() => {'status': status.wire, 'note': ?note};
}
