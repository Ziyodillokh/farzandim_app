// Qayta tasdiq oynasi (TZ U62): `parvoz_core` qayta tasdiqli so'rovdan (`stepUp: true`, masalan erta ketish qarori)
// oldin `ApiClient.stepUpPrompt` ni chaqiradi — ilova shu yerda PIN / barmoq izi sahifasini (`PinConfirmPage`) ildiz
// navigatorida ochadi. `true` — so'rov qurilma kaliti bilan imzolanib ketadi; `false` (yopildi) — so'rov ketmaydi,
// `StepUpCancelledFailure` (ekranlar buni xato deb ko'rsatmaydi).
//
// - Bir vaqtda bitta oyna: oyna ochiq turganda kelgan boshqa so'rovlar o'sha tasdiqni kutadi (ikkinchi sahifa
//   ochilmaydi). `StepUpInterceptor` ham shunday ishlaydi (`_pendingConfirm`) va har so'rovni tasdiqdan keyin o'zi,
//   alohida imzolaydi — bitta tasdiq kutayotgan bir nechta so'rovga yetadi.
// - Oyna ochiq turganda ilova qulflansa (fonda uzoq turdi, qulf qatlami) yoki sessiya tugasa / telefon tozalansa /
//   to'siq yoki majburiy yangilash kelsa — oyna yopiladi va natija `false` (so'rov osilib qolmaydi).
// - Izoh matni so'rov bo'yicha ([stepUpReasons]); yangi qayta tasdiqli yo'l (rahbar ilovasi amallari) — bitta qator.

import 'dart:async';

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Tasdiq sahifasidagi izoh: `'METHOD /yo'l'` (`:nom` — istalgan bitta bo'lak; yo'l oxiridan solishtiriladi, `/api`
/// kabi asos e'tiborsiz). Yo'q bo'lsa — [stepUpDefaultReason].
const Map<String, String> stepUpReasons = {
  'POST /school/attendance/early-exits/:id/decision': 'Erta ketish qarorini PIN kod bilan tasdiqlang',
  'POST /school/leader/announcements': "E'lonni PIN kod bilan tasdiqlang",
  'POST /school/leader/payments/verifications/:id/answer': 'Chekka javobni PIN kod bilan tasdiqlang',
  'POST /school/leader/payments/verifications/:id/close': 'Chekni yopishni PIN kod bilan tasdiqlang',
  'POST /school/school-mode/emergency/off': "School Mode'ni qaytarishni PIN kod bilan tasdiqlang",
  'POST /school/school-mode/exceptions/:id/revoke': 'Istisnoni bekor qilishni PIN kod bilan tasdiqlang',
  'POST /school/cards/:id/block': 'Kartani bloklashni PIN kod bilan tasdiqlang',
  'POST /school/leader/staff': 'Yangi xodimni PIN kod bilan tasdiqlang',
  'POST /school/leader/staff/:id/suspend': "To'xtatishni PIN kod bilan tasdiqlang",
  'POST /school/leader/staff/:id/resume': 'Qayta faollashtirishni PIN kod bilan tasdiqlang',
  'POST /school/staff/:id/mobile-revoke': 'Ilovadan chiqarishni PIN kod bilan tasdiqlang',
  'POST /school/staff/:id/app-code': 'Ulanish kodini PIN kod bilan tasdiqlang',
};

const String stepUpDefaultReason = 'Amalni PIN kod bilan tasdiqlang';

/// [context] so'rovi uchun izoh.
String stepUpReason(StepUpContext context, {Map<String, String> reasons = stepUpReasons}) {
  final path = _segments(context.path);
  for (final MapEntry(:key, :value) in reasons.entries) {
    final space = key.indexOf(' ');
    if (space > 0 &&
        key.substring(0, space) == context.method &&
        _endsWith(path, _segments(key.substring(space + 1)))) {
      return value;
    }
  }
  return stepUpDefaultReason;
}

List<String> _segments(String path) => path.split('/').where((part) => part.isNotEmpty).toList();

bool _endsWith(List<String> path, List<String> pattern) {
  if (pattern.isEmpty || pattern.length > path.length) return false;
  final offset = path.length - pattern.length;
  for (var index = 0; index < pattern.length; index++) {
    final part = pattern[index];
    if (!part.startsWith(':') && part != path[offset + index]) return false;
  }
  return true;
}

typedef _OpenPrompt = ({Route<bool> route, Completer<bool> result});

/// Tasdiq oynasini ochadi va yopadi. [navigator] — ilova ildiz navigatori; [canAsk] — oyna ochilishi mumkinmi
/// (ulangan, to'siqsiz, qulfi ochiq).
class StepUpPromptHost {
  StepUpPromptHost({required this.navigator, required this.canAsk});

  final NavigatorState? Function() navigator;
  final bool Function() canAsk;

  _OpenPrompt? _open;

  bool get isOpen => _open != null;

  /// `ApiClient.stepUpPrompt`: ochiq oyna bo'lsa — uning natijasi (yangi sahifa ochilmaydi).
  Future<bool> ask(StepUpContext context) {
    final open = _open;
    if (open != null) return open.result.future;
    final state = navigator();
    if (state == null || !state.mounted || !canAsk()) return Future.value(false);
    final route = pinConfirmRoute(reason: stepUpReason(context));
    final result = Completer<bool>();
    _open = (route: route, result: result);
    unawaited(state.push(route).then((confirmed) => _settle(result, confirmed: confirmed ?? false)));
    return result.future;
  }

  /// Qulf, sessiya tugashi yoki to'siq: ochiq oyna yopiladi, kutayotgan so'rovlar — `false`.
  void cancel() {
    final open = _open;
    if (open == null) return;
    _settle(open.result, confirmed: false);
    // Holat o'zgarishi qurilish paytida kelishi mumkin — sahifa keyinroq olib tashlanadi.
    scheduleMicrotask(() {
      final route = open.route;
      if (route.isActive) route.navigator?.removeRoute(route);
    });
  }

  void _settle(Completer<bool> result, {required bool confirmed}) {
    if (identical(_open?.result, result)) _open = null;
    if (!result.isCompleted) result.complete(confirmed);
  }
}

bool _canAsk(AppGate gate, LockStatus lock) =>
    gate.signedIn && gate.blockCode == null && gate.update == null && lock == LockStatus.unlocked;

/// Ilova bo'ylab bitta oyna boshqaruvchisi (`UstozApp` uni `ApiClient.stepUpPrompt` ga beradi).
final stepUpPromptProvider = Provider<StepUpPromptHost>((ref) {
  final host = StepUpPromptHost(
    navigator: () => ref.read(routerProvider).routerDelegate.navigatorKey.currentState,
    canAsk: () => _canAsk(ref.read(appGateProvider), ref.read(lockControllerProvider).status),
  );
  void recheck() {
    if (!_canAsk(ref.read(appGateProvider), ref.read(lockControllerProvider).status)) host.cancel();
  }

  ref
    ..listen(appGateProvider, (_, _) => recheck())
    ..listen(lockControllerProvider.select((state) => state.status), (_, _) => recheck())
    ..onDispose(host.cancel);
  return host;
});
