// Zaxira kirish (TZ U02): maktab kodi, login, parol va vebda yoqilgan 2FA kodi. Server 2FA kodini so'rasa
// (`TOTP_REQUIRED`) — kod maydoni ochiladi. Muvaffaqiyatli kirishdan keyin router o'zi ichkariga o'tkazadi.
// Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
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
    appBar: AppBar(title: const Text('Login va parol bilan kirish')),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: AutofillGroup(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _field(_school, 'login.school', 'Maktab kodi', hint: '24-maktab'),
                  _field(_username, 'login.username', 'Login', autofill: AutofillHints.username),
                  _field(_password, 'login.password', 'Parol', autofill: AutofillHints.password, obscure: true),
                  if (_needsTotp)
                    _field(
                      _totp,
                      'login.totp',
                      '2FA kodi',
                      autofill: AutofillHints.oneTimeCode,
                      digits: true,
                    ),
                  if (_error case final error?)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(error, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                    ),
                  FilledButton(
                    key: const Key('login.submit'),
                    onPressed: _busy ? null : _submit,
                    child: Text(_busy ? 'Kirilmoqda…' : 'Kirish'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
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
    child: TextField(
      key: Key(key),
      controller: controller,
      enabled: !_busy,
      obscureText: obscure,
      autocorrect: false,
      enableSuggestions: false,
      keyboardType: digits ? TextInputType.number : null,
      inputFormatters: digits ? [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)] : null,
      autofillHints: autofill == null ? null : [autofill],
      decoration: InputDecoration(labelText: label, hintText: hint),
    ),
  );
}
