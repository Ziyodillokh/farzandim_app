// Rahbar «To'lovlar»i yo'llari (TZ U60) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - ko'rish (`payments.view`, direktor va admin): oy holati, oilalar, cheklar, chek rasmi (backend orqali — saqlash
//   havolasi telefonga chiqmaydi, prod'da imzoli MinIO havolalari ishlamaydi);
// - javob va yopish (`payments.manage`, telefonda faqat direktor) — PIN / barmoq izi bilan (`stepUp`) va `Idempotency-Key`.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Bir sahifada nechta qator.
const int paymentsPageSize = 20;

/// Javob yoki yopish bajarildi. `verification` — server javobi; o'qib bo'lmasa `null` (amal baribir bajarilgan).
typedef VerificationResult = ({PaymentVerification? verification});

class LeaderPaymentsRepository {
  LeaderPaymentsRepository(this._api);

  static const _base = '/school/leader/payments';
  static const _verifications = '$_base/verifications';

  final ApiClient _api;

  static String _verification(String id) => '$_verifications/${Uri.encodeComponent(id)}';

  Future<PaymentSummary> summary() async =>
      PaymentSummary.fromJson(jsonObject(await _api.get('$_base/summary'), 'payments.summary'));

  Future<LeaderPage<PaymentFamily>> families({required PaymentFilter filter, int page = 1}) async {
    final json = jsonObject(
      await _api.get(_base, query: {'filter': filter.wire, 'page': page, 'limit': paymentsPageSize}),
      'payments',
    );
    return LeaderPage.fromJson(json, PaymentFamily.fromJson);
  }

  /// [status] `null` — hammasi (ochiqlari birinchi). `openCount` — ochiq cheklar (filtrdan qat'i nazar).
  Future<LeaderPage<PaymentVerification>> verifications({VerificationStatus? status, int page = 1}) async {
    final json = jsonObject(
      await _api.get(
        _verifications,
        query: {'status': ?status?.wire, 'page': page, 'limit': paymentsPageSize},
      ),
      'verifications',
    );
    final counts = json['counts'];
    return LeaderPage.fromJson(
      json,
      PaymentVerification.fromJson,
      openCount: counts is Map ? jsonObject(counts, 'counts').optionalInt('OPEN') : null,
    );
  }

  /// Chek rasmi — token bilan, backend orqali.
  Future<Uint8List> receipt(String id) => _api.getBytes('${_verification(id)}/receipt');

  /// Bitta amal (javob yoki yopish) uchun kalit: javobi kelmagan amal shu kalit bilan qayta yuborilsa, server uni
  /// ikkinchi marta bajarmaydi.
  static String newSubmissionKey() => newIdempotencyKey();

  /// Javob (ota-onaga boradi) va ixtiyoriy yangi eslatma sanasi. PIN oynasi yopilsa — [StepUpCancelledFailure], so'rov
  /// ketmaydi.
  Future<VerificationResult> answer(String id, VerificationAnswer answer, {required String submissionKey}) async =>
      _result(
        await _api.post(
          '${_verification(id)}/answer',
          data: answer.toJson(),
          stepUp: true,
          idempotencyKey: submissionKey,
        ),
      );

  /// Yopish: yopilgan chekka javob berib bo'lmaydi.
  Future<VerificationResult> close(String id, {required String submissionKey}) async =>
      _result(await _api.post('${_verification(id)}/close', stepUp: true, idempotencyKey: submissionKey));

  static VerificationResult _result(Object? data) {
    try {
      return (verification: PaymentVerification.fromJson(jsonObject(data, 'verification')));
    } on ProtocolFailure catch (failure) {
      // Amal serverda bajarilgan — xato ko'rsatilsa, direktor uni takrorlab qo'yadi. Matn jurnalga yozilmaydi.
      debugPrint('ustoz: verification response unreadable — ${failure.detail}');
      return (verification: null);
    }
  }
}

final leaderPaymentsRepositoryProvider = Provider<LeaderPaymentsRepository>(
  (ref) => LeaderPaymentsRepository(ref.watch(parvozCoreProvider).api),
);
