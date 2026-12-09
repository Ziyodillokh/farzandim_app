// Ulanish (TZ U01, dizayn E01/E01·b): rahbar bergan bir martalik kod. QR havolasidan ochilsa kod maydonga o'zi
// tushadi (ilova ichida skaner yo'q). Muvaffaqiyatli ulanishdan keyin router o'zi bosh sahifaga o'tkazadi
// (sessiya hodisasi).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ConnectPage extends ConsumerStatefulWidget {
  const ConnectPage({super.key, this.initialCode});

  /// QR havolasidan kelgan kod (`parvozustoz://activate?code=…`) — maydonga qo'yiladi, «Ulanish» ni xodim bosadi.
  final String? initialCode;

  @override
  ConsumerState<ConnectPage> createState() => _ConnectPageState();
}

class _ConnectPageState extends ConsumerState<ConnectPage> {
  late final _code = TextEditingController(text: widget.initialCode ?? '');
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
      setState(() => _error = 'Ulanish kodini kiriting.');
      return;
    }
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
            GButton(key: const Key('connect.submit'), label: 'Ulanish', loading: _busy, onPressed: _connect),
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
          const SizedBox(height: 12),
          Text(
            'Parvoz Employees',
            textAlign: TextAlign.center,
            style: GText.label.copyWith(color: GColors.textFaint, letterSpacing: 1.2),
          ),
          const Center(child: GTile(icon: GIcons.qrCode, size: 64)),
          Text('Ilovani ulash', textAlign: TextAlign.center, style: GText.h1),
          Text(
            widget.initialCode == null
                ? 'Rahbaringiz bergan ulanish kodini kiriting (varaqdagi 10 belgi).'
                : 'Kod havoladan olindi. Rahbaringiz bergan varaqdagi kod bilan solishtiring va «Ulanish» ni bosing.',
            textAlign: TextAlign.center,
            style: GText.caption,
          ),
          if (note != null) GNote(text: note, kind: GNoteKind.warn),
          GTextField(
            key: const Key('connect.code'),
            label: 'Ulanish kodi',
            hint: 'ABCD-EFG-HJK',
            controller: _code,
            enabled: !_busy,
            error: _error,
            autocorrect: false,
            enableSuggestions: false,
            textCapitalization: TextCapitalization.characters,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _connect(),
          ),
          const Center(
            child: GChip(label: 'Bir martalik kod', icon: GIcons.lockSimple),
          ),
        ],
      ),
    );
  }
}
