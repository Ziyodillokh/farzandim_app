// Ilova darvozasi: xodim ulanganmi, to'siq bormi (TZ E31), ilova eskirganmi. Router faqat shu holatga qarab yo'l
// tanlaydi; holat `parvoz_core` sessiya hodisalaridan va `/mobile/config` dan yig'iladi.

import 'dart:async';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class AppGate {
  const AppGate({required this.signedIn, this.freshSignIn = false, this.endReason, this.blockCode, this.update});

  final bool signedIn;

  /// Sessiya shu jarayonda kod / login bilan ochildi (`SessionStarted`). `false` — ombordan tiklangan: ilova qulfi
  /// faqat yangi ulanishda PIN o'rnatishni taklif qiladi (TZ U04).
  final bool freshSignIn;

  /// Sessiya nega tugadi (ulanish ekranidagi izoh uchun).
  final SessionEndReason? endReason;

  /// To'siq — sessiya saqlanadi, holat ekrani.
  final String? blockCode;

  /// Majburiy yangilash — boshqa hamma narsadan ustun.
  final UpdateRequired? update;

  AppGate withBlock(String code) =>
      AppGate(signedIn: signedIn, freshSignIn: freshSignIn, endReason: endReason, blockCode: code, update: update);

  AppGate withoutBlock() => AppGate(signedIn: signedIn, freshSignIn: freshSignIn, endReason: endReason, update: update);

  AppGate withUpdate(UpdateRequired value) =>
      AppGate(signedIn: signedIn, freshSignIn: freshSignIn, endReason: endReason, blockCode: blockCode, update: value);
}

final appGateProvider = NotifierProvider<AppGateController, AppGate>(AppGateController.new);

class AppGateController extends Notifier<AppGate> {
  Future<void>? _refreshing;

  @override
  AppGate build() {
    final subscription = ref.watch(parvozCoreProvider).session.events.listen(_onEvent);
    ref.onDispose(subscription.cancel);
    return AppGate(signedIn: ref.watch(initialSignedInProvider));
  }

  void _onEvent(SessionEvent event) {
    state = switch (event) {
      SessionStarted() => AppGate(signedIn: true, freshSignIn: true, update: state.update),
      SessionEnded(:final reason) => AppGate(signedIn: false, endReason: reason, update: state.update),
      SessionBlocked(:final code) => state.withBlock(code),
      final UpdateRequired update => state.withUpdate(update),
    };
  }

  /// Ishga tushganda va oldingi planga qaytganda (bir vaqtda bittasi):
  /// - fonda tozalangan sessiya — `restore()` hodisasi holatni yangilaydi;
  /// - ishga tushishda ombor o'qilmagan bo'lsa (Keychain hali ochilmagan) — endi topilgan sessiya tiklanadi;
  /// - majburiy yangilash. Config o'qilmasa ilova ishlayveradi — eski versiyaga server baribir 426 qaytaradi.
  Future<void> refresh() => _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<void> _refresh() async {
    final core = ref.read(parvozCoreProvider);
    try {
      final hasSession = await core.session.restore();
      if (hasSession && !state.signedIn && ref.read(sessionResumeAllowedProvider)) {
        state = AppGate(signedIn: true, update: state.update);
      }
      final config = await core.config.fetch();
      if (config.updateRequired) {
        state = state.withUpdate(UpdateRequired(minVersion: config.minSupported, storeUrl: config.storeUrl));
      }
    } on Object catch (error) {
      // Faqat xato turi — xabar matnida server qaytargan ma'lumot bo'lishi mumkin.
      debugPrint('ustoz: refresh skipped — ${error.runtimeType}');
    }
  }

  /// To'siq ekranidagi «Qayta urinish»: muvaffaqiyatli so'rovdan keyingina to'siq olinadi (miltillash yo'q).
  Future<void> retryBlocked() async {
    try {
      await ref.read(parvozCoreProvider).api.get('/school/auth/me');
      state = state.withoutBlock();
    } on ApiFailure catch (failure) {
      debugPrint('ustoz: still blocked — ${failure.runtimeType}');
    }
  }
}
