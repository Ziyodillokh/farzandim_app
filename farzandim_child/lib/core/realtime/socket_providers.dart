// ─────────────────────────────────────────────────────────────────────
// Socket.io Riverpod providers — Child App (Sprint 4.4.11 + 4.4.25)
// ─────────────────────────────────────────────────────────────────────
//
// Parent App'dagi pattern bilan parallel:
//   socketConnectionProvider — UI debug indicator
//   socketLifecycleProvider — pairing state'ga listen, auto connect/disconnect
//                             + restrictions WS event'larini
//                             `RestrictionsSyncService.sync()` ga ulash

import 'dart:async';

import 'package:farzandim_child/core/feature_flags.dart';
import 'package:farzandim_child/core/realtime/socket_client.dart';
import 'package:farzandim_child/features/app_restrictions/presentation/providers/restrictions_sync_provider.dart';
import 'package:farzandim_child/features/pairing/data/models/pairing_state.dart';
import 'package:farzandim_child/features/pairing/presentation/providers/pairing_provider.dart';
import 'package:farzandim_child/growth/kirish/data/session_close.dart';
import 'package:farzandim_child/growth/kirish/data/account_scope.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// UI'da watch qilish uchun connection state (debug indicator).
final socketConnectionProvider = StreamProvider<SocketConnectionState>((ref) {
  final client = ref.watch(socketClientProvider);
  return client.stateStream;
});

/// Pairing state'ga listen qiladi: paired → connect, notPaired/error →
/// disconnect. Side-effect — value qaytarmaydi.
///
/// `main.dart` ChildApp build'da bir marta `ref.watch(socketLifecycleProvider)`.
///
/// **Sprint 4.4.25:** restrictions WS event'lari ham shu yerda
/// ulanadi — `app_limit:*` yoki `schedule:*` event paytida
/// `RestrictionsSyncService.sync()` chaqiriladi.
final socketLifecycleProvider = Provider<void>((ref) {
  final client = ref.watch(socketClientProvider);

  // WS subscription'lar (paired bo'lganda boshlanadi, unpair'da yopiladi).
  final subs = <StreamSubscription<dynamic>>[];

  void cancelAll() {
    for (final s in subs) {
      s.cancel();
    }
    subs.clear();
  }

  void wireRestrictionListeners() {
    final sync = ref.read(restrictionsSyncServiceProvider);
    // AppLimit (per-package quota) — Sprint 4.4.25.
    subs.add(
      client
          .eventStream('app_limit:created')
          .listen((_) => unawaited(sync.sync())),
    );
    subs.add(
      client
          .eventStream('app_limit:updated')
          .listen((_) => unawaited(sync.sync())),
    );
    subs.add(
      client
          .eventStream('app_limit:deleted')
          .listen((_) => unawaited(sync.sync())),
    );
    // Schedule (vaqt-window BLOCK/ALLOW) — eski.
    subs.add(
      client
          .eventStream('schedule:created')
          .listen((_) => unawaited(sync.sync())),
    );
    subs.add(
      client
          .eventStream('schedule:updated')
          .listen((_) => unawaited(sync.sync())),
    );
    subs.add(
      client
          .eventStream('schedule:deleted')
          .listen((_) => unawaited(sync.sync())),
    );
    // Rejim (Routine) — "Ilova cheklovlar" oynalari (Android per-app, iOS
    // virtual "tanlangan ilovalar" elementi).
    for (final event in const [
      'routine:created',
      'routine:updated',
      'routine:deleted',
    ]) {
      subs.add(client.eventStream(event).listen((_) => unawaited(sync.sync())));
    }
  }

  // Sessiya signallari — har konteyner faqat o'z akkauntiga javob beradi
  // (v5: qurilma egasi yoki mehmon akkaunt).
  void wireSessionListeners() {
    // "Bir bola = bir qurilma" qoidasi: backend bola yangi qurilmaga
    // (parent tasdiqi yoki QR re-pair orqali) ko'chgan paytda eski qurilma
    // shu signalni oladi. Lokal pairing'ni avtomatik tozalab, /pairing
    // ekraniga qaytarish — eski telefon foydalanuvchi profili bilan
    // ishlashda davom etmaydi.
    subs.add(
      client.eventStream('child:unpaired').listen((payload) {
        debugPrint('SocketLifecycle (Child): child:unpaired');
        if (kGrowthV5) {
          // v5: «Bu qurilmada chiqildi» (A12) — sabab bilan.
          unawaited(
            handleChildUnpaired(
              payload,
              guest: ref.read(activeGuestProvider),
              registry: ref.read(accountRegistryProvider),
              pairing: ref.read(pairingStateProvider.notifier),
              pairedChildId: ref.read(pairingStateProvider).childId,
            ),
          );
          return;
        }
        unawaited(ref.read(pairingStateProvider.notifier).unpair());
      }),
    );

    // Login sessiyasi yopildi (tiklash, boshqa qurilmada kirish, ruxsat
    // o'zgarishi) — faqat shu akkauntning shu qurilmadagi sessiyasi bo'lsa.
    if (kGrowthV5) {
      subs.add(
        client.eventStream('session:closed').listen((payload) {
          unawaited(
            handleSessionClosed(
              payload,
              guest: ref.read(activeGuestProvider),
              registry: ref.read(accountRegistryProvider),
              pairing: ref.read(pairingStateProvider.notifier),
            ),
          );
        }),
      );
    }
  }

  // O'ZINING room'iga qo'shilish — avval HECH QAERDA chaqirilmagan edi
  // (faqat `joinChildRoom` metodi yozilgan, lekin ishlatilmagan). Natijada
  // backend `emitToChild` (gamification profile:updated va h.k.) WS orqali
  // hech qachon yetib kelmasdi — faqat ekran qayta ochilganda (HTTP
  // refetch) ko'rinardi. DON "real-time kelmayapti" shikoyatining asosiy
  // sababi shu edi.
  void joinOwnRoom() {
    final childId = ref.read(pairingStateProvider).childId;
    if (childId == null || childId.isEmpty) return;
    unawaited(client.joinChildRoom(childId));
  }

  ref.listen<AppPairingState>(pairingStateProvider, (previous, next) {
    final wasPaired = previous?.status == PairingStatus.paired;
    final isPaired = next.status == PairingStatus.paired;

    if (!wasPaired && isPaired) {
      debugPrint('SocketLifecycle (Child): paired → connecting');
      client.connect();
      // Cheklovlar qurilma egasiniki — mehmon konteyneri ularni olmaydi.
      if (ref.read(activeGuestProvider) == null) wireRestrictionListeners();
      wireSessionListeners();
    } else if (wasPaired && !isPaired) {
      debugPrint('SocketLifecycle (Child): unpair → disconnect');
      cancelAll();
      client.disconnect();
    }
  }, fireImmediately: true);

  // Har CONNECT/RECONNECT'da qaytadan join — socket.io reconnect yangi
  // session yaratadi, eski room a'zoligi saqlanmaydi. Bu subscription
  // `subs`ga QO'SHILMAYDI — unpair/re-pair davomida ham (cancelAll butun
  // umr davomida faqat restriction listener'larni tozalaydi) tirik qolishi
  // kerak, aks holda qayta pairing'dan keyin join-on-reconnect ishlamay
  // qoladi.
  final connSub = client.stateStream.listen((state) {
    if (state == SocketConnectionState.connected) joinOwnRoom();
  });

  ref.onDispose(() {
    cancelAll();
    connSub.cancel();
  });
});
