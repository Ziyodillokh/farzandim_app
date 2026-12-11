// Zaxira kirish (TZ U02, dizayn E02): maktab kodi, login va parol — ulanish kodi qo'lda bo'lmasa. Ilovada 2FA yo'q (egasi
// qarori 2026-12-11): direktor va administrator parol bilan kirmaydi, server `LEADER_CODE_ONLY` qaytaradi va ekran kod
// bilan ulanish yo'lini tushuntiradi. Muvaffaqiyatli kirishdan keyin router o'zi ichkariga o'tkazadi.

import 'dart:async';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/brand_logo.dart';
import 'package:flutter/material.dart';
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
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final controller in [_school, _username, _password]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if ([_school, _username, _password].any((controller) => controller.text.trim().isEmpty)) {
      setState(() => _error = 'Maktab kodi, login va parolni kiriting.');
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(parvozCoreProvider)
          .session
          .login(LoginCredentials(school: _school.text, username: _username.text, password: _password.text));
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _error = failureText(failure));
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
          if (_error case final error?) ...[
            GNote(key: const Key('login.error'), text: error, kind: GNoteKind.warn),
            const SizedBox(height: 10),
          ],
          GButton(
            key: const Key('login.submit'),
            label: 'Kirish',
            loading: _busy,
            onPressed: () => unawaited(_submit()),
          ),
        ],
      ),
      children: [
        const Align(alignment: Alignment.centerLeft, child: BrandLogo(size: 60)),
        Text('Login va parol', style: GText.h1),
        Text(
          "Ulanish kodi qo'lingizda bo'lmasa. Direktor va administrator ilovaga faqat ulanish kodi bilan ulanadi.",
          style: GText.caption,
        ),
        AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _field(_school, 'login.school', 'Maktab kodi', hint: '24-maktab'),
              _field(_username, 'login.username', 'Login', autofill: AutofillHints.username),
              _field(
                _password,
                'login.password',
                'Parol',
                autofill: AutofillHints.password,
                obscure: true,
                onSubmitted: (_) => unawaited(_submit()),
              ),
            ],
          ),
        ),
      ],
    ),
  );

  /// Oxirgi maydondan boshqasida klaviaturadagi «Keyingi» keyingi maydonga o'tkazadi; parolda «Tayyor» — kirish.
  Widget _field(
    TextEditingController controller,
    String key,
    String label, {
    String? hint,
    String? autofill,
    bool obscure = false,
    ValueChanged<String>? onSubmitted,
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
      textInputAction: onSubmitted == null ? TextInputAction.next : TextInputAction.done,
      onSubmitted: onSubmitted,
      autofillHints: autofill == null ? null : [autofill],
    ),
  );
}
