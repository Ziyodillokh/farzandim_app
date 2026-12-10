// «Boshqaruv» → o'quvchi kartasi (D15) matnlari (o'zbek, lotin): karta raqami, holati, bloklash sababi va xatolar;
// o'quvchilar ro'yxati (sinf ichida) va qidiruv.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show idempotencyInProgress;
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:parvoz_core/parvoz_core.dart';

// ─── O'quvchi kartasi (D15) ────────────────────────────────────────────

/// «0024 0019 12» — 10 xonali raqam guruhlab, qatorga bo'linmaydi.
String cardNumberText(String number) {
  if (number.length != 10 || int.tryParse(number) == null) return number;
  return '${number.substring(0, 4)}$nbsp${number.substring(4, 8)}$nbsp${number.substring(8)}';
}

String cardStatusTitle(CardStatus status) => switch (status) {
  CardStatus.active => 'Faol',
  CardStatus.lost => "Yo'qolgan",
  CardStatus.blocked => 'Bloklangan',
};

GChipKind cardStatusKind(CardStatus status) => switch (status) {
  CardStatus.active => GChipKind.ok,
  CardStatus.lost || CardStatus.blocked => GChipKind.sos,
};

/// Bloklangan karta izohi: «3-dekabr · Singan» (izohsiz — faqat sana).
String cardBlockedText(StudentCardInfo card) {
  final reason = card.blockedReason;
  final note = reason == null || reason == 'LOST' || reason == 'BLOCKED' ? null : reason;
  return [
    if (card.blockedAt case final at?) leaderDayMonth(at),
    ?note,
  ].join(dot);
}

/// Sarlavha ostida: «6-B · P-0912» (bor qismlari).
String studentPlaceLine(String? className, String? studentCode) => [
  if (className != null && className.isNotEmpty) classLabel(className),
  if (studentCode != null && studentCode.isNotEmpty) studentCode.replaceAll('-', '‑'),
].join(dot);

/// Bugungi kirish (D15): «Kirish · 08:41 · karta», «Kartasiz · 08:41, navbatchi» yoki «Bugun kirmagan».
String entryTodayText(StudentEntry? entry) {
  if (entry == null) return 'Bugun kirmagan';
  final time = entry.time;
  return switch (entry.method) {
    EntryMethod.card => 'Kirish$dot$time${dot}karta',
    EntryMethod.qr => 'Kirish$dot$time${dot}QR',
    EntryMethod.kiosk => 'Kartasiz$dot$time, navbatchi',
    EntryMethod.manual => "Kartasiz$dot$time, qo'lda",
  };
}

/// Bloklash oynasida — vasiy Parvoz Parents ilovasida bo'lsa (server push yuboradi; SMS yo'q).
const blockParentNote = 'Ota-onaga xabar ketadi${dot}ilova orqali';

String blockChoiceTitle(CardBlockChoice choice) => switch (choice) {
  CardBlockChoice.lost => "Yo'qoldi",
  CardBlockChoice.broken => 'Singan',
  CardBlockChoice.other => 'Boshqa',
};

String blockFailureText(ApiFailure failure) => switch (failure) {
  NetworkFailure() => "Javob kelmadi — karta bloklangan bo'lishi mumkin. Qayta urinsangiz, takrorlanmaydi.",
  RequestFailure(code: idempotencyInProgress) => "So'rov hali bajarilmoqda — birozdan so'ng sahifani yangilang.",
  RequestFailure(statusCode: 404) => 'Karta topilmadi — sahifani yangilang.',
  RequestFailure(statusCode: 403, code: ApiErrorCode.forbidden) => "Kartani bloklashga huquqingiz yo'q.",
  _ => failureText(failure),
};

// ─── O'quvchilar ro'yxati va qidiruv ──────────────────────────────────

/// Faol kartasi yo'q o'quvchi qatoridagi belgi.
const noCardLabel = "karta yo'q";

/// Ismi yozilmagan o'quvchi — bo'sh qator emas.
String studentListTitle(StudentListItem item) {
  final name = item.fullName.trim();
  return name.isEmpty ? "Ism ko'rsatilmagan" : name;
}

/// Sinf ro'yxatida — karta holati (kartasiz qatorda yonida [noCardLabel] belgisi).
String rosterCardText(StudentListItem item) => item.hasActiveCard ? 'Karta faol' : "Kioskdan o'tolmaydi";

/// Qidiruvda — sinfi («6-B», chiziqcha yonida bo'linmaydi); sinfsiz o'quvchi — «Sinfsiz».
String foundStudentClassText(StudentListItem item) => switch (item.className) {
  final name? => classLabel(name),
  null => 'Sinfsiz',
};

/// Sinf ro'yxati xatosi: sinf yo'q (404) yoki vakolatdan tashqari (403) — tushunarli izoh.
String rosterFailureText(ApiFailure failure) => switch (failure) {
  RequestFailure(statusCode: 404) => "Sinf topilmadi — o'chirilgan yoki boshqa maktabniki. Davomatni yangilang.",
  RequestFailure(statusCode: 403) => "Bu sinf o'quvchilarini ko'rishga vakolatingiz yo'q.",
  _ => failureText(failure),
};
