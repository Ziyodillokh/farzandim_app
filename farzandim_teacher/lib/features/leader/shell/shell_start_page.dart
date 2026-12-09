// Ilovaga kirish (`/`): xodim vakolati (`/auth/me` → `shells`) hali noma'lum — yangi ulanishda bir lahza. Vakolat kelishi
// bilan router o'z qobig'ining bosh sahifasini ochadi (`shell_mode.dart`); `/me` o'qilmasa — o'qituvchi qobig'i.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class ShellStartPage extends StatelessWidget {
  const ShellStartPage({super.key});

  @override
  Widget build(BuildContext context) => const Scaffold(
    backgroundColor: GColors.bg,
    body: GScreen.fill(
      key: Key('shell.start'),
      body: Center(child: CircularProgressIndicator()),
    ),
  );
}
