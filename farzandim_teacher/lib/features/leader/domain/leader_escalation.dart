// Rahbariyatga bildirilgan suhbatlar — direktor tomoni (TZ U16, U55, dizayn D06, D07). Shakl — docs/USTOZ-AUTH-API.md
// «Ota-onalar xabarlari va «Rahbariyatga bildirish»» (`LeaderEscalationsService`): ustozning suhbat ko'rinishi, faqat
// `unread`siz (adresatning o'qilmaganlari direktorga ko'rsatilmaydi), qo'shimcha `teacher: { id, fullName }` — suhbatni
// bildirgan adresat. Matn faqat ekranda; logga yozilmaydi.

import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Direktorda o'qilmaganlar hisobi yo'q: ustozning suhbat modeli 0 bilan o'qiladi (rahbar ekranida ishlatilmaydi).
Map<String, Object?> _withoutUnread(Map<String, Object?> json) => {...json, 'unread': 0};

String _teacherName(Map<String, Object?> json) => json.requireObject('teacher').requireString('fullName');

@immutable
final class Escalation {
  const Escalation({required this.thread, required this.teacherName});

  factory Escalation.fromJson(Map<String, Object?> json) {
    final thread = ParentThread.fromJson(_withoutUnread(json));
    if (!thread.isEscalated) throw const ProtocolFailure('escalatedAt: date-time expected');
    return Escalation(thread: thread, teacherName: _teacherName(json));
  }

  final ParentThread thread;

  /// Suhbatni bildirgan ustoz (suhbat adresati).
  final String teacherName;

  String get id => thread.id;

  DateTime get escalatedAt => thread.escalatedAt!;
}

@immutable
final class EscalationDetail {
  const EscalationDetail({required this.detail, required this.teacherName});

  factory EscalationDetail.fromJson(Map<String, Object?> json) {
    final detail = ThreadDetail.fromJson(_withoutUnread(json));
    if (!detail.thread.isEscalated) throw const ProtocolFailure('escalatedAt: date-time expected');
    return EscalationDetail(detail: detail, teacherName: _teacherName(json));
  }

  final ThreadDetail detail;
  final String teacherName;

  ParentThread get thread => detail.thread;

  DateTime get escalatedAt => thread.escalatedAt!;

  EscalationDetail withDetail(ThreadDetail next) => EscalationDetail(detail: next, teacherName: teacherName);
}

/// `GET /leader/escalations` → sahifa va `counts.open`.
LeaderPage<Escalation> escalationPage(Map<String, Object?> json) => LeaderPage.fromJson(
  json,
  Escalation.fromJson,
  openCount: json.requireObject('counts').requireInt('open'),
);

/// Bildirilgan suhbatlar va «Shoshilinch» e'lon — faqat direktorga (server ham tekshiradi: admin — `403`).
bool isDirectorRole(String? role) => role == 'DIRECTOR';
