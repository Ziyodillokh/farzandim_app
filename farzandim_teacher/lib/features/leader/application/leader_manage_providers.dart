// «Boshqaruv» → To'lovlar (D16), Hisobotlar (D17) va Audit (D18) holati: bitta so'rovli ko'rinishlar va sahifalangan
// ro'yxatlar (cheklar holat bo'yicha, oilalar filtr bo'yicha, audit filtr bo'yicha); o'quvchilar ro'yxati (sinf yoki
// qidiruv bo'yicha).

import 'dart:typed_data';

import 'package:farzandim_teacher/features/leader/application/leader_paging.dart';
import 'package:farzandim_teacher/features/leader/data/leader_payments_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_reports_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_students_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

// ─── To'lovlar (D16) ──────────────────────────────────────────────────

/// Oy holati.
final AutoDisposeFutureProvider<PaymentSummary> paymentSummaryProvider = FutureProvider.autoDispose<PaymentSummary>(
  (ref) => ref.watch(leaderPaymentsRepositoryProvider).summary(),
);

class VerificationListController extends LeaderPagedController<PaymentVerification, VerificationStatus?> {
  @override
  Future<LeaderPage<PaymentVerification>> fetch(VerificationStatus? arg, int page) =>
      ref.read(leaderPaymentsRepositoryProvider).verifications(status: arg, page: page);

  @override
  String idOf(PaymentVerification item) => item.id;
}

/// Cheklar: holat bo'yicha (`null` — hammasi, ochiqlari birinchi).
final AutoDisposeAsyncNotifierProviderFamily<
  VerificationListController,
  LeaderPage<PaymentVerification>,
  VerificationStatus?
>
verificationListProvider = AsyncNotifierProvider.autoDispose
    .family<VerificationListController, LeaderPage<PaymentVerification>, VerificationStatus?>(
      VerificationListController.new,
    );

class FamilyListController extends LeaderPagedController<PaymentFamily, PaymentFilter> {
  @override
  Future<LeaderPage<PaymentFamily>> fetch(PaymentFilter arg, int page) =>
      ref.read(leaderPaymentsRepositoryProvider).families(filter: arg, page: page);

  @override
  String idOf(PaymentFamily item) => item.id;
}

/// Oilalar (eslatmalar): filtr bo'yicha.
final AutoDisposeAsyncNotifierProviderFamily<FamilyListController, LeaderPage<PaymentFamily>, PaymentFilter>
familyListProvider = AsyncNotifierProvider.autoDispose
    .family<FamilyListController, LeaderPage<PaymentFamily>, PaymentFilter>(FamilyListController.new);

/// Chek rasmi (ochilganda yuklanadi; ko'rish oynasi yopilsa — xotiradan chiqadi).
final AutoDisposeFutureProviderFamily<Uint8List, String> receiptProvider = FutureProvider.autoDispose
    .family<Uint8List, String>((ref, id) => ref.watch(leaderPaymentsRepositoryProvider).receipt(id));

// ─── Hisobotlar (D17) va audit (D18) ──────────────────────────────────

final AutoDisposeFutureProviderFamily<LeaderReport, ReportPeriod> leaderReportProvider = FutureProvider.autoDispose
    .family<LeaderReport, ReportPeriod>((ref, period) => ref.watch(leaderReportsRepositoryProvider).report(period));

class AuditListController extends LeaderPagedController<AuditEntry, AuditFilter> {
  @override
  Future<LeaderPage<AuditEntry>> fetch(AuditFilter arg, int page) =>
      ref.read(leaderReportsRepositoryProvider).audit(filter: arg, page: page);

  @override
  String idOf(AuditEntry item) => item.id;
}

/// Audit: filtr bo'yicha (hammasi, «Sezgir» yoki kanal; yangisi birinchi).
final AutoDisposeAsyncNotifierProviderFamily<AuditListController, LeaderPage<AuditEntry>, AuditFilter>
auditListProvider = AsyncNotifierProvider.autoDispose.family<AuditListController, LeaderPage<AuditEntry>, AuditFilter>(
  AuditListController.new,
);

// ─── O'quvchilar (sinf ro'yxati va qidiruv) ───────────────────────────

class StudentListController extends LeaderPagedController<StudentListItem, StudentQuery> {
  @override
  Future<LeaderPage<StudentListItem>> fetch(StudentQuery arg, int page) =>
      ref.read(leaderStudentsRepositoryProvider).students(arg, page: page);

  @override
  String idOf(StudentListItem item) => item.id;
}

/// So'rov bo'yicha: har qidiruv matni — alohida ro'yxat. Matn o'zgarsa eskisi kuzatilmaydi va yopiladi — kech kelgan
/// javobi ekranga chiqmaydi.
final AutoDisposeAsyncNotifierProviderFamily<StudentListController, LeaderPage<StudentListItem>, StudentQuery>
studentListProvider = AsyncNotifierProvider.autoDispose
    .family<StudentListController, LeaderPage<StudentListItem>, StudentQuery>(StudentListController.new);
