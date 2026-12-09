// Ishga tushib bo'lmadi (plagin yoki xavfsiz ombor xatosi) — bo'sh ekran o'rniga tushuntirish va «Qayta urinish».
// Ko'rinish — dizayn E31 andozasi ([StatusView]).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/design/theme.dart';
import 'package:farzandim_teacher/features/status/status_view.dart';
import 'package:flutter/material.dart';

class StartupFailureApp extends StatelessWidget {
  const StartupFailureApp({required this.onRetry, super.key});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: GTheme.dark,
    home: StatusView(
      icon: GIcons.warningCircle,
      hue: GHue.rose,
      title: 'Ilova ochilmadi',
      message: "Ilovani ishga tushirib bo'lmadi. Qayta urinib ko'ring — takrorlansa, telefonni qayta yoqing.",
      actions: [
        GButton(
          key: const Key('startup.retry'),
          label: 'Qayta urinish',
          icon: GIcons.arrowCounterClockwise,
          onPressed: onRetry,
        ),
      ],
    ),
  );
}
