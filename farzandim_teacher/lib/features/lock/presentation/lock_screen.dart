// Qulf ekrani (TZ E05, U04, dizayn E05): PIN yoki (yoqilgan bo'lsa) barmoq izi / yuz bilan ochiladi — biometriya oynasi
// ekran ochilganda o'zi chiqadi; qolgan urinishlar ko'rsatiladi; «PIN kodni unutdingizmi?» — telefon tozalanib, xodim
// qayta ulanadi.

import 'dart:async';

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// PIN tekshiruvi natijasi uchun matn (`null` — xabar yo'q).
String? pinCheckText(PinCheck result, int remainingAttempts) => switch (result) {
  PinCheck.accepted || PinCheck.wiped => null,
  PinCheck.rejected =>
    "PIN kod noto'g'ri. Yana $remainingAttempts ta urinish qoldi — "
        '${PinPolicy.maxFailures} ta xatodan keyin ilovadan chiqarilasiz.',
  PinCheck.unavailable => "Telefon xotirasini o'qib bo'lmadi. Qayta urinib ko'ring.",
};

/// Biometriya natijasi uchun matn (`null` — xabar yo'q: muvaffaqiyat yoki foydalanuvchi o'zi bekor qildi).
String? biometricResultText(BiometricResult result, {bool enabling = false}) => switch (result) {
  BiometricResult.success || BiometricResult.cancelled => null,
  BiometricResult.lockout => "Barmoq izi / yuz vaqtincha to'xtatildi (ko'p urinish). PIN kodni kiriting.",
  BiometricResult.invalidated =>
    enabling
        ? "Barmoq izi yoki yuz yozilmagan. Telefon sozlamalarida qo'shib, Profilda yoqing."
        : "Telefondagi barmoq izlari yoki yuz o'zgargan — xavfsizlik uchun PIN kodni kiriting. Biometriyani "
              'Profilda qayta yoqishingiz mumkin.',
  BiometricResult.unavailable => "Barmoq izi / yuz bilan ochib bo'lmadi. PIN kodni kiriting.",
};

/// PIN ekranlaridagi xato/ogohlantirish joyi: bo'sh bo'lsa ham balandligi saqlanadi — klaviatura sakramaydi.
class PinMessage extends StatelessWidget {
  const PinMessage({required this.text, required this.messageKey, super.key});

  final String? text;
  final Key messageKey;

  @override
  Widget build(BuildContext context) {
    final text = this.text;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 44),
      child: Center(
        child: text == null
            ? null
            : Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Semantics(
                  liveRegion: true,
                  child: Text(text, key: messageKey, textAlign: TextAlign.center, style: GText.error),
                ),
              ),
      ),
    );
  }
}

/// Barmoq izi tugmasi — PIN klaviaturasining pastki chap katagida (dizayn E05).
class BiometricKey extends StatelessWidget {
  const BiometricKey({required this.label, required this.onTap, super.key});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    semanticLabel: label,
    onTap: onTap,
    child: const SizedBox.square(
      dimension: 72,
      child: Center(child: GIcon(GIcons.fingerprint, size: 34, color: GColors.link)),
    ),
  );
}

class LockScreen extends ConsumerStatefulWidget {
  const LockScreen({super.key});

  @override
  ConsumerState<LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends ConsumerState<LockScreen> {
  String? _message;
  bool _prompted = false;

  @override
  void initState() {
    super.initState();
    // Ekran ochilganda biometriya oynasi o'zi chiqadi (bir marta; qayta — tugma bilan).
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && ref.read(lockControllerProvider).biometrics) _promptOnce();
    });
  }

  void _promptOnce() {
    if (_prompted) return;
    _prompted = true;
    unawaited(_biometric());
  }

  Future<void> _biometric() async {
    final result = await ref.read(lockControllerProvider.notifier).unlockWithBiometrics();
    if (!mounted) return;
    setState(() => _message = biometricResultText(result));
  }

  Future<void> _check(String pin) async {
    final controller = ref.read(lockControllerProvider.notifier);
    final result = await controller.check(pin);
    if (!mounted) return;
    setState(() => _message = pinCheckText(result, ref.read(lockControllerProvider).remainingAttempts));
  }

  Future<void> _forgot() async {
    final confirmed = await showGSheet<bool>(context, builder: (_) => const _ForgotSheet());
    if (confirmed ?? false) await ref.read(lockControllerProvider.notifier).forgetPin();
  }

  @override
  Widget build(BuildContext context) {
    // Noldan ochilganda biometriya belgisi ombordan keyinroq keladi.
    ref.listen(lockControllerProvider.select((state) => state.biometrics), (previous, enabled) {
      if (enabled) _promptOnce();
    });
    final failures = ref.watch(lockControllerProvider.select((state) => state.failures));
    final biometrics = ref.watch(lockControllerProvider.select((state) => state.biometrics));
    final message =
        _message ?? (failures > 0 ? pinCheckText(PinCheck.rejected, PinPolicy.maxFailures - failures) : null);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        body: Center(
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const GTile(icon: GIcons.lockSimple, size: 48),
                const SizedBox(height: 12),
                Text('PIN kodni kiriting', textAlign: TextAlign.center, style: GText.h2),
                PinMessage(text: message, messageKey: const Key('lock.message')),
                PinPad(
                  onCompleted: _check,
                  leading: biometrics
                      ? BiometricKey(
                          key: const Key('lock.biometric'),
                          label: 'Barmoq izi yoki yuz bilan ochish',
                          onTap: _biometric,
                        )
                      : null,
                ),
                GLink(key: const Key('lock.forgot'), label: 'PIN kodni unutdingizmi?', onPressed: _forgot),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ForgotSheet extends StatelessWidget {
  const _ForgotSheet();

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('PIN kodni unutdingizmi?', style: GText.h2),
      const SizedBox(height: 8),
      Text(
        'Ilovadan chiqasiz. Qayta kirish uchun rahbaringizdan yangi ulanish kodi oling yoki login va parol bilan '
        "kiring, keyin yangi PIN kod o'rnatasiz.",
        style: GText.caption,
      ),
      const SizedBox(height: 20),
      GButton(
        key: const Key('lock.forgot.confirm'),
        label: 'Chiqish',
        kind: GButtonKind.sos,
        icon: GIcons.signOut,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 8),
      GButton(label: 'Bekor qilish', kind: GButtonKind.ghost, onPressed: () => Navigator.of(context).pop(false)),
    ],
  );
}
