// Ulanish (TZ U01, dizayn E01/E01·b): asosiy yo'l — rahbar bergan varaqdagi QR kodni ilova ichida skanerlash; kod topilsa
// ilova darhol ulanadi. Kodni qo'lda kiritish ham bor. Telefon kamerasi bilan ochilgan QR havolasida kod maydonga o'zi
// tushadi, «Ulanish» ni xodim bosadi. Muvaffaqiyatli ulanishdan keyin router o'zi bosh sahifaga o'tkazadi (sessiya
// hodisasi).

import 'dart:async';

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/activation_code.dart';
import 'package:farzandim_teacher/features/connect/brand_logo.dart';
import 'package:farzandim_teacher/features/connect/scan_code_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Kod to'liq emas yoki varaqda bo'lmaydigan belgi bor (masalan, U) — server so'rovisiz.
const incompleteCodeText = "Kod to'liq emas yoki xato yozilgan. Varaqdagi 10 belgini tekshirib, qayta kiriting.";

class ConnectPage extends ConsumerStatefulWidget {
  const ConnectPage({super.key, this.initialCode});

  /// QR havolasidan kelgan kod (`parvozustoz://activate?code=…`) — maydonga qo'yiladi, «Ulanish» ni xodim bosadi.
  final String? initialCode;

  @override
  ConsumerState<ConnectPage> createState() => _ConnectPageState();
}

class _ConnectPageState extends ConsumerState<ConnectPage> {
  late final _code = TextEditingController(text: groupActivationCode(widget.initialCode ?? ''));
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    final code = _code.text.trim();
    if (code.isEmpty) {
      setState(() => _error = 'Ulanish kodini kiriting yoki QR kodni skanerlang.');
      return;
    }
    // To'liq bo'lmagan yoki begona belgili kod serverga ketmaydi — xodim darhol nimani tuzatishni ko'radi.
    if (parseActivationCode(code) == null) {
      setState(() => _error = incompleteCodeText);
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(parvozCoreProvider).session.activate(code);
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _error = failureText(failure));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _scan() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final code = await scanActivationCode(context);
    if (code == null || !mounted) return;
    _code.text = formatActivationCode(code);
    await _connect();
  }

  @override
  Widget build(BuildContext context) {
    final reason = ref.watch(appGateProvider.select((gate) => gate.endReason));
    final note = reason == null ? null : endReasonText(reason);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        dock: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ValueListenableBuilder<TextEditingValue>(
              valueListenable: _code,
              builder: (context, value, _) => GButton(
                key: const Key('connect.submit'),
                label: 'Ulanish',
                // Kod yozilmaguncha asosiy tugma — skaner (yuqorida); «Ulanish» esa ikkinchi darajali ko'rinadi.
                kind: value.text.trim().isEmpty ? GButtonKind.ghost : GButtonKind.primary,
                loading: _busy,
                onPressed: () => unawaited(_connect()),
              ),
            ),
            const SizedBox(height: 4),
            GLink(
              key: const Key('connect.toLogin'),
              label: "Kod yo'qmi? Login va parol bilan kirish",
              icon: GIcons.lockKey,
              onPressed: _busy ? null : () => context.push(AppRoutes.login),
            ),
          ],
        ),
        children: [
          const SizedBox(height: 4),
          const Center(child: BrandLogo()),
          Text(
            'Parvoz Employees',
            textAlign: TextAlign.center,
            style: GText.label.copyWith(color: GColors.textFaint, letterSpacing: 1.2),
          ),
          Text('Ilovani ulash', textAlign: TextAlign.center, style: GText.h1),
          Text(
            widget.initialCode == null
                ? "Rahbaringiz bergan varaqdagi QR kodni skanerlang — ilova o'zi ulanadi."
                : 'Kod havoladan olindi. Rahbaringiz bergan varaqdagi kod bilan solishtiring va «Ulanish» ni bosing.',
            textAlign: TextAlign.center,
            style: GText.caption,
          ),
          if (note != null) GNote(text: note, kind: GNoteKind.warn),
          GButton(
            key: const Key('connect.scan'),
            label: 'QR kodni skanerlash',
            icon: GIcons.scan,
            kind: widget.initialCode == null ? GButtonKind.primary : GButtonKind.ghost,
            onPressed: _busy ? null : () => unawaited(_scan()),
          ),
          const _OrDivider(label: "yoki kodni qo'lda kiriting"),
          GTextField(
            key: const Key('connect.code'),
            label: 'Ulanish kodi (varaqdagi 10 belgi)',
            hint: 'ABCD-EFG-HJK',
            controller: _code,
            enabled: !_busy,
            error: _error,
            autocorrect: false,
            enableSuggestions: false,
            // Tavsiya/so'z yig'ish (composing) yo'q klaviatura — formatlagich chiziqcha qo'yganda harf ikkilanmaydi.
            keyboardType: TextInputType.visiblePassword,
            textCapitalization: TextCapitalization.characters,
            inputFormatters: const [ActivationCodeInputFormatter()],
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => unawaited(_connect()),
          ),
          const Center(
            child: GChip(label: 'Bir martalik kod', icon: GIcons.lockSimple),
          ),
        ],
      ),
    );
  }
}

class _OrDivider extends StatelessWidget {
  const _OrDivider({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final line = Expanded(child: Container(height: 1, color: GColors.fieldBorder));
    return Row(
      children: [
        line,
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(label, style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
        line,
      ],
    );
  }
}
