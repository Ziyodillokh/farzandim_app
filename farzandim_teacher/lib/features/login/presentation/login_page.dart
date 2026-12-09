// Zaxira kirish (TZ U02, dizayn E02): maktab kodi, login, parol va vebda yoqilgan 2FA kodi. Server 2FA kodini so'rasa
// (`TOTP_REQUIRED`) — kod maydoni ochiladi. Muvaffaqiyatli kirishdan keyin router o'zi ichkariga o'tkazadi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _school = TextEditingController();
  final _username = TextEditingController();
  final _password = TextEditingController();
  final _totp = TextEditingController();
  bool _needsTotp = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final controller in [_school, _username, _password, _totp]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if ([_school, _username, _password].any((controller) => controller.text.trim().isEmpty)) {
      setState(() => _error = 'Maktab kodi, login va parolni kiriting.');
      return;
    }
    if (_needsTotp && _totp.text.trim().length != 6) {
      setState(() => _error = '6 xonali kodni kiriting.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(parvozCoreProvider)
          .session
          .login(
            LoginCredentials(
              school: _school.text,
              username: _username.text,
              password: _password.text,
              totp: _needsTotp ? _totp.text : null,
            ),
          );
    } on ApiFailure catch (failure) {
      if (!mounted) return;
      setState(() {
        if (failure case RequestFailure(code: ApiErrorCode.totpRequired)) _needsTotp = true;
        _error = failureText(failure);
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: GColors.bg,
    body: GScreen(
      top: Align(
        alignment: Alignment.centerLeft,
        child: GIconButton(
          key: const Key('login.back'),
          icon: GIcons.caretLeft,
          label: 'Orqaga',
          onPressed: _busy ? null : () => context.pop(),
        ),
      ),
      // Xato tugma ustida: klaviatura ochiq bo'lsa ham ko'rinadi.
      dock: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_error case final error?) ...[GNote(text: error, kind: GNoteKind.warn), const SizedBox(height: 10)],
          GButton(key: const Key('login.submit'), label: 'Kirish', loading: _busy, onPressed: _submit),
        ],
      ),
      children: [
        const Align(
          alignment: Alignment.centerLeft,
          child: GTile(icon: GIcons.lockKey, size: 64),
        ),
        Text('Login va parol', style: GText.h1),
        Text("Ulanish kodi bo'lmasa. 2FA kodi — telefoningizdagi autentifikator ilovada.", style: GText.caption),
        AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _field(_school, 'login.school', 'Maktab kodi', hint: '24-maktab'),
              _field(_username, 'login.username', 'Login', autofill: AutofillHints.username),
              _field(_password, 'login.password', 'Parol', autofill: AutofillHints.password, obscure: true),
              if (_needsTotp)
                _field(_totp, 'login.totp', '2FA kodi', autofill: AutofillHints.oneTimeCode, digits: true),
            ],
          ),
        ),
      ],
    ),
  );

  Widget _field(
    TextEditingController controller,
    String key,
    String label, {
    String? hint,
    String? autofill,
    bool obscure = false,
    bool digits = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: GTextField(
      key: Key(key),
      label: label,
      hint: hint,
      controller: controller,
      enabled: !_busy,
      obscure: obscure,
      showLabel: obscure ? "Parolni ko'rsatish" : null,
      hideLabel: obscure ? 'Parolni yashirish' : null,
      autocorrect: false,
      enableSuggestions: false,
      keyboardType: digits ? TextInputType.number : null,
      inputFormatters: digits ? [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)] : null,
      autofillHints: autofill == null ? null : [autofill],
    ),
  );
}
