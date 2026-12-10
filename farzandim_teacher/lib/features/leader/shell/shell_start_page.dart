// Ilovaga kirish (`/`): xodim vakolati (`/auth/me` → `shells`) hali noma'lum va eslab qolinmagan — yangi ulanish yoki shu
// versiyaga birinchi o'tish. Vakolat kelishi bilan router o'z qobig'ining bosh sahifasini ochadi (`shell_mode.dart`).
// Javob [shellStartGrace] dan oshsa — «sekin» izohi, `/me` o'qilmasa — xato; ikkalasida ham «Qayta urinish». Qobiq
// taxmin qilinmaydi: noto'g'ri qobiq (masalan, faqat rahbarga o'qituvchi «Bugun» i) 403 bilan ochilardi.

import 'dart:async';

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Shuncha kutilgach «Qayta urinish» ko'rsatiladi (tarmoq vaqti chegarasi 15–30 s — shuncha jim aylanmasin).
const Duration shellStartGrace = Duration(seconds: 6);

class ShellStartPage extends ConsumerStatefulWidget {
  const ShellStartPage({super.key});

  @override
  ConsumerState<ShellStartPage> createState() => _ShellStartPageState();
}

class _ShellStartPageState extends ConsumerState<ShellStartPage> {
  Timer? _grace;
  bool _slow = false;

  @override
  void initState() {
    super.initState();
    _startGrace();
  }

  @override
  void dispose() {
    _grace?.cancel();
    super.dispose();
  }

  void _startGrace() {
    _grace?.cancel();
    _slow = false;
    _grace = Timer(shellStartGrace, () {
      if (mounted) setState(() => _slow = true);
    });
  }

  void _retry() {
    setState(_startGrace);
    ref.invalidate(staffMeProvider);
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(staffMeProvider);
    final error = me.hasError && !me.isLoading ? me.error : null;
    final note = switch (error) {
      final ApiFailure failure => failureText(failure),
      Object() => "Ma'lumotni yuklab bo'lmadi. Qayta urinib ko'ring.",
      null => _slow ? "Javob kechikyapti — internet sekin yoki yo'q." : null,
    };
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        key: const Key('shell.start'),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (error == null) const Center(child: CircularProgressIndicator()),
                if (note != null) ...[
                  if (error == null) const SizedBox(height: 20),
                  GNote(
                    key: Key(error == null ? 'shell.start.slow' : 'shell.start.error'),
                    kind: error == null ? GNoteKind.plain : GNoteKind.warn,
                    icon: error == null ? GIcons.wifiSlash : GIcons.warningCircle,
                    text: note,
                  ),
                  const SizedBox(height: 12),
                  GButton(
                    key: const Key('shell.start.retry'),
                    label: 'Qayta urinish',
                    kind: GButtonKind.ghost,
                    icon: GIcons.arrowClockwise,
                    onPressed: _retry,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
