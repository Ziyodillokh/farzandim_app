// Ulanish (TZ U01): rahbar bergan bir martalik kod. Vaqtinchalik ko'rinish — QR skaner va «Tungi shisha» dizayni G1
// tasdig'idan keyin (P26). Muvaffaqiyatli ulanishdan keyin router o'zi bosh sahifaga o'tkazadi (sessiya hodisasi).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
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
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Parvoz Employees', style: theme.textTheme.headlineMedium, textAlign: TextAlign.center),
                  const SizedBox(height: 24),
                  if (note != null) ...[
                    Text(note, style: theme.textTheme.bodyMedium, textAlign: TextAlign.center),
                    const SizedBox(height: 16),
                  ],
                  Text(
                    widget.initialCode == null
                        ? 'Rahbaringiz bergan ulanish kodini kiriting (varaqdagi 10 belgi).'
                        : 'Kod havoladan olindi. Rahbaringiz bergan varaqdagi kod bilan solishtiring va «Ulanish» ni bosing.',
                    style: theme.textTheme.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    key: const Key('connect.code'),
                    controller: _code,
                    enabled: !_busy,
                    autocorrect: false,
                    enableSuggestions: false,
                    textCapitalization: TextCapitalization.characters,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) => _connect(),
                    decoration: InputDecoration(
                      labelText: 'Ulanish kodi',
                      hintText: 'ABCD-EFG-HJK',
                      errorText: _error,
                      errorMaxLines: 3,
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    key: const Key('connect.submit'),
                    onPressed: _busy ? null : _connect,
                    child: Text(_busy ? 'Ulanmoqda…' : 'Ulanish'),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    key: const Key('connect.toLogin'),
                    onPressed: _busy ? null : () => context.push(AppRoutes.login),
                    child: const Text("Kod yo'qmi? Login va parol bilan kirish"),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
