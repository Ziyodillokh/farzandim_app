// Ota-onalar xabarlari (TZ U13–U17): faqat xodimning o'ziga yozilgan suhbatlar. Shakl — docs/USTOZ-AUTH-API.md
// «Ota-onalar xabarlari» (`StaffThreadsService.view` / `detail`). Matn faqat ekranda; logga yozilmaydi.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Xodim javobining eng ko'p uzunligi (server `STAFF_REPLY_MAX`).
const staffReplyMax = 2000;

enum ThreadStatus {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  open('OPEN'),
  resolved('RESOLVED');
  // dart format on

  const ThreadStatus(this.wire);

  final String wire;

  static ThreadStatus parse(String value) =>
      values.firstWhere((s) => s.wire == value, orElse: () => throw ProtocolFailure('status: $value'));
}

/// Ro'yxat filtri: «Ochiq», «Hal qilindi» yoki hammasi.
enum ThreadFilter {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  open('OPEN'),
  resolved('RESOLVED'),
  all('ALL');
  // dart format on

  const ThreadFilter(this.wire);

  final String wire;
}

/// Ro'yxat so'rovi: filtr va qidiruv (ota-ona yoki o'quvchi ismi). Bo'sh qidiruv — qidiruvsiz bilan bir xil.
@immutable
final class ThreadQuery {
  const ThreadQuery(this.filter, {this.search = ''});

  final ThreadFilter filter;
  final String search;

  /// Serverga boradigan qidiruv: bo'shliqlarsiz, bo'sh bo'lsa `null`.
  String? get term {
    final value = search.trim();
    return value.isEmpty ? null : value;
  }

  @override
  bool operator ==(Object other) => other is ThreadQuery && other.filter == filter && other.term == term;

  @override
  int get hashCode => Object.hash(filter, term);
}

enum MessageAuthor {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  parent('PARENT'),
  staff('STAFF');
  // dart format on

  const MessageAuthor(this.wire);

  final String wire;

  static MessageAuthor parse(String value) =>
      values.firstWhere((a) => a.wire == value, orElse: () => throw ProtocolFailure('author: $value'));
}

/// Yangi qiymat (server kengaysa) — [other]: suhbat ochilaversin.
enum GuardianRelation {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  mother('MOTHER'),
  father('FATHER'),
  grandparent('GRANDPARENT'),
  other('OTHER');
  // dart format on

  const GuardianRelation(this.wire);

  final String wire;

  static GuardianRelation parse(String? value) => values.firstWhere((r) => r.wire == value, orElse: () => other);
}

/// Ota-ona xabari mavzusi (`PARENT_TOPICS`). Noma'lum qiymat — [other].
enum ParentTopic {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  absence('ABSENCE'),
  earlyPickup('EARLY_PICKUP'),
  homework('HOMEWORK'),
  progress('PROGRESS'),
  meeting('MEETING'),
  behavior('BEHAVIOR'),
  wellbeing('WELLBEING'),
  bullying('BULLYING'),
  advice('ADVICE'),
  payment('PAYMENT'),
  document('DOCUMENT'),
  suggestion('SUGGESTION'),
  problem('PROBLEM'),
  thanks('THANKS'),
  extraLesson('EXTRA_LESSON'),
  other('OTHER');
  // dart format on

  const ParentTopic(this.wire);

  final String wire;

  static ParentTopic? parse(String? value) =>
      value == null ? null : values.firstWhere((t) => t.wire == value, orElse: () => other);
}

@immutable
final class ThreadCounts {
  const ThreadCounts({required this.unread, required this.open});

  factory ThreadCounts.fromJson(Map<String, Object?> json) =>
      ThreadCounts(unread: json.requireInt('unread'), open: json.requireInt('open'));

  /// O'qilmagan xabari bor suhbatlar.
  final int unread;

  /// Ochiq suhbatlar.
  final int open;

  @override
  bool operator ==(Object other) => other is ThreadCounts && other.unread == unread && other.open == open;

  @override
  int get hashCode => Object.hash(unread, open);
}

/// Ro'yxat qatoridagi oxirgi xabar (qisqartirilgan).
@immutable
final class ThreadPreview {
  const ThreadPreview({required this.author, required this.text, required this.at, this.topic});

  factory ThreadPreview.fromJson(Map<String, Object?> json) => ThreadPreview(
    author: MessageAuthor.parse(json.requireString('author')),
    text: json.optionalString('text') ?? '',
    at: json.requireDateTime('at'),
    topic: ParentTopic.parse(json.optionalString('topic')),
  );

  final MessageAuthor author;
  final String text;
  final DateTime at;

  /// Ota-onaning mavzu ko'rsatgan eng so'nggi xabari mavzusi (ro'yxat qatoridagi belgi); yo'q bo'lsa — `null`.
  final ParentTopic? topic;
}

@immutable
final class ParentThread {
  const ParentThread({
    required this.id,
    required this.status,
    required this.guardianName,
    required this.relation,
    required this.studentName,
    required this.className,
    required this.lastAuthor,
    required this.lastMessageAt,
    required this.unread,
    this.escalatedAt,
    this.preview,
  });

  factory ParentThread.fromJson(Map<String, Object?> json) {
    final guardian = json.requireObject('guardian');
    final student = json.requireObject('student');
    final preview = json['preview'];
    return ParentThread(
      id: json.requireString('id'),
      status: ThreadStatus.parse(json.requireString('status')),
      guardianName: guardian.requireString('fullName'),
      relation: GuardianRelation.parse(guardian.optionalString('relation')),
      studentName: student.requireString('name'),
      className: student.optionalString('className') ?? '',
      lastAuthor: MessageAuthor.parse(json.requireString('lastAuthor')),
      lastMessageAt: json.requireDateTime('lastMessageAt'),
      unread: json.requireInt('unread'),
      escalatedAt: json.optionalDateTime('escalatedAt'),
      preview: preview == null ? null : ThreadPreview.fromJson(jsonObject(preview, 'preview')),
    );
  }

  final String id;
  final ThreadStatus status;
  final String guardianName;
  final GuardianRelation relation;
  final String studentName;
  final String className;
  final MessageAuthor lastAuthor;
  final DateTime lastMessageAt;

  /// Xodim o'qimagan xabarlar soni.
  final int unread;

  /// «Rahbariyatga bildirilgan» vaqt; `null` — bildirilmagan.
  final DateTime? escalatedAt;

  /// Faqat ro'yxatda keladi.
  final ThreadPreview? preview;

  bool get isEscalated => escalatedAt != null;
  bool get isOpen => status == ThreadStatus.open;

  /// O'qildi deb belgilangan nusxa.
  ParentThread markedRead() => ParentThread(
    id: id,
    status: status,
    guardianName: guardianName,
    relation: relation,
    studentName: studentName,
    className: className,
    lastAuthor: lastAuthor,
    lastMessageAt: lastMessageAt,
    unread: 0,
    escalatedAt: escalatedAt,
    preview: preview,
  );
}

@immutable
final class ThreadMessage {
  const ThreadMessage({
    required this.id,
    required this.author,
    required this.body,
    required this.createdAt,
    required this.seen,
    this.topic,
    this.byName,
  });

  factory ThreadMessage.fromJson(Map<String, Object?> json) => ThreadMessage(
    id: json.requireString('id'),
    author: MessageAuthor.parse(json.requireString('author')),
    topic: ParentTopic.parse(json.optionalString('topic')),
    body: json.requireString('body'),
    createdAt: json.requireDateTime('createdAt'),
    seen: json['seen'] == true,
    byName: json.optionalString('byName'),
  );

  final String id;
  final MessageAuthor author;
  final ParentTopic? topic;
  final String body;
  final DateTime createdAt;

  /// Qarshi tomon o'qidimi (xodim xabari uchun — ota-ona).
  final bool seen;

  /// Xodim xabarini adresatdan boshqa xodim (direktor) yozgan bo'lsa — uning ismi.
  final String? byName;
}

/// Suhbat xabarlari bilan (eng yangi 200 tasi, eskisi oldin).
@immutable
final class ThreadDetail {
  const ThreadDetail({required this.thread, required this.messages, this.parentReadAt});

  factory ThreadDetail.fromJson(Map<String, Object?> json) => ThreadDetail(
    thread: ParentThread.fromJson(json),
    parentReadAt: json.optionalDateTime('parentReadAt'),
    messages: json.requireList('messages', ThreadMessage.fromJson),
  );

  final ParentThread thread;
  final DateTime? parentReadAt;
  final List<ThreadMessage> messages;

  ThreadDetail markedRead() =>
      ThreadDetail(thread: thread.markedRead(), messages: messages, parentReadAt: parentReadAt);
}

@immutable
final class ThreadPage {
  const ThreadPage({required this.items, required this.page, required this.totalPages, required this.counts});

  factory ThreadPage.fromJson(Map<String, Object?> json) {
    final pagination = json.requireObject('pagination');
    return ThreadPage(
      items: json.requireList('items', ParentThread.fromJson),
      page: pagination.requireInt('page'),
      totalPages: pagination.requireInt('totalPages'),
      counts: ThreadCounts.fromJson(json.requireObject('counts')),
    );
  }

  final List<ParentThread> items;
  final int page;
  final int totalPages;
  final ThreadCounts counts;

  bool get hasMore => page < totalPages;
}
