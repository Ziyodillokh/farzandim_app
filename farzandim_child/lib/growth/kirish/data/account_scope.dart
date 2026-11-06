// Faol akkauntga qarab ilova ildizi: mehmon akkaunt faol bo'lsa
// ProviderScope shu bolaning tokenlari va «juftlash» holati bilan qayta
// quriladi (barcha xotiradagi ma'lumot ham shu akkauntniki — almashganda
// tozalanadi). Qurilma egasi uchun hech narsa o'zgarmaydi: haqiqiy
// PairingNotifier, nazorat xizmatlari va fon isolate'i avvalgidek.

import 'dart:async';

import 'package:farzandim_child/core/auth/session_events.dart';
import 'package:farzandim_child/core/auth/token_storage.dart';
import 'package:farzandim_child/features/pairing/data/models/pairing_state.dart';
import 'package:farzandim_child/features/pairing/presentation/providers/pairing_provider.dart';
import 'package:farzandim_child/growth/kirish/data/account_registry.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Ro'yxat (testlarda almashtiriladi).
final accountRegistryProvider = Provider<AccountRegistry>(
  (_) => AccountRegistry.instance,
);

class AccountScope extends StatefulWidget {
  const AccountScope({super.key, required this.registry, required this.child});

  final AccountRegistry registry;
  final Widget child;

  @override
  State<AccountScope> createState() => _AccountScopeState();
}

class _AccountScopeState extends State<AccountScope> {
  StreamSubscription<void>? _revoked;

  AccountRegistry get registry => widget.registry;
  Widget get child => widget.child;

  @override
  void initState() {
    super.initState();
    // Qurilma egasining sessiyasi bekor qilindi (mehmonniki — o'z notifier'ida):
    // A12 sababini eslab qolamiz. Juftlashni PairingNotifier o'zi tozalaydi.
    _revoked = SessionEvents.revoked.listen((_) {
      if (registry.activeGuest != null) return;
      unawaited(
        registry.ownerClosed(
          notice: closedReasonFromWire(SessionEvents.lastReason),
        ),
      );
    });
  }

  @override
  void dispose() {
    unawaited(_revoked?.cancel());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: registry,
      builder: (context, _) {
        final guest = registry.activeGuest;
        return ProviderScope(
          key: ValueKey('account:${guest?.childId ?? 'owner'}'),
          overrides: [
            accountRegistryProvider.overrideWithValue(registry),
            if (guest != null) ...[
              tokenStorageProvider.overrideWithValue(
                guestTokenStorage(guest.childId),
              ),
              pairingStateProvider.overrideWith(
                (ref) => GuestPairingNotifier(guest, registry),
              ),
            ],
          ],
          child: child,
        );
      },
    );
  }
}

/// Mehmon akkaunt uchun «juftlash» holati: faqat bola kimligi. Nazorat
/// xizmatlarini ishga tushirmaydi va qurilma egasining saqlangan juftlashiga
/// tegmaydi. Sessiya bekor qilinsa — akkaunt shu qurilmadan chiqariladi (A12).
class GuestPairingNotifier extends StateNotifier<AppPairingState>
    implements PairingNotifier {
  GuestPairingNotifier(this.account, this._registry)
    : super(
        AppPairingState(
          status: PairingStatus.paired,
          parentUid: '',
          childId: account.childId,
          childName: account.name,
        ),
      ) {
    _revoked = SessionEvents.revoked.listen((_) => _closed());
  }

  final DeviceAccount account;
  final AccountRegistry _registry;
  StreamSubscription<void>? _revoked;

  Future<void> _closed() => _registry.signOutGuest(
    account.childId,
    notice: closedReasonFromWire(SessionEvents.lastReason),
  );

  @override
  void dispose() {
    unawaited(_revoked?.cancel());
    super.dispose();
  }

  @override
  Future<void> unpair() => _registry.signOutGuest(account.childId);

  @override
  Future<void> handleSessionRevoked() => _closed();

  @override
  Future<void> updateChildName(String name) async {
    state = state.copyWith(childName: name);
    await _registry.upsert(account.copyWith(name: name), activate: true);
  }

  @override
  void clearSessionEndedNotice() {}

  @override
  void resetToNotPaired() {
    unawaited(unpair());
  }

  @override
  dynamic noSuchMethod(Invocation invocation) {
    // Juftlash amallari (kod, QR, tiklash) mehmon akkauntda ma'nosiz.
    debugPrint('[accounts] mehmon akkauntda ${invocation.memberName}');
    return super.noSuchMethod(invocation);
  }
}
