// Rahbar yo'llari (TZ U53, U54) — faqat rahbar sessiyasiga (panel kodi bilan ulangan direktor / admin; boshqa telefonga
// `403 MOBILE_LEADER_ONLY`), butun maktab bo'yicha. Javob shakli — docs/USTOZ-AUTH-API.md «Rahbar: bosh sahifa va
// davomat».

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:url_launcher/url_launcher.dart';

class LeaderRepository {
  LeaderRepository(this._api);

  final ApiClient _api;

  Future<LeaderHome> home() async => LeaderHome.fromJson(jsonObject(await _api.get('/school/leader/home'), 'home'));

  Future<LeaderAttendance> attendance() async =>
      LeaderAttendance.fromJson(jsonObject(await _api.get('/school/leader/attendance'), 'attendance'));

  Future<LeaderClassDay> classDay(String classId) async => LeaderClassDay.fromJson(
    jsonObject(await _api.get('/school/leader/attendance/classes/${Uri.encodeComponent(classId)}'), 'class'),
  );

  /// Bugun kechikkan yoki kelmaganlar butun maktab bo'yicha (D04), sinf va ism tartibida.
  Future<LeaderPage<AttendanceListRow>> attendanceStudents(AttendanceListStatus status, {int page = 1}) async =>
      LeaderPage.fromJson(
        jsonObject(
          await _api.get('/school/leader/attendance/students', query: {'status': status.wire, 'page': page}),
          'students',
        ),
        AttendanceListRow.fromJson,
      );
}

final leaderRepositoryProvider = Provider<LeaderRepository>(
  (ref) => LeaderRepository(ref.watch(parvozCoreProvider).api),
);

/// «Maktab» (D03).
final AutoDisposeFutureProvider<LeaderHome> leaderHomeProvider = FutureProvider.autoDispose<LeaderHome>(
  (ref) => ref.watch(leaderRepositoryProvider).home(),
);

/// «Davomat» (D04); «Maktab» ham «Diqqat» bandlaridagi sinf nomlari uchun shuni o'qiydi.
final AutoDisposeFutureProvider<LeaderAttendance> leaderAttendanceProvider =
    FutureProvider.autoDispose<LeaderAttendance>((ref) => ref.watch(leaderRepositoryProvider).attendance());

/// Sinf ichida kim yo'q (D05).
final AutoDisposeFutureProviderFamily<LeaderClassDay, String> leaderClassDayProvider = FutureProvider.autoDispose
    .family<LeaderClassDay, String>((ref, classId) => ref.watch(leaderRepositoryProvider).classDay(classId));

/// Telefon raqamiga qo'ng'iroq (tizim «Telefon» ilovasi); `false` — ochib bo'lmadi.
typedef PhoneDialer = Future<bool> Function(String phone);

/// Testlarda — soxta (haqiqiy qo'ng'iroq ochilmaydi).
final phoneDialerProvider = Provider<PhoneDialer>((ref) => dialPhone);

Future<bool> dialPhone(String phone) async {
  final digits = phone.replaceAll(RegExp(r'[^\d+]'), '');
  if (digits.isEmpty) return false;
  try {
    return await launchUrl(Uri(scheme: 'tel', path: digits));
  } on Object catch (error) {
    // Raqam jurnalga yozilmaydi — faqat xato turi; foydalanuvchiga raqam xabarda ko'rsatiladi.
    debugPrint('ustoz: dial failed — ${error.runtimeType}');
    return false;
  }
}
