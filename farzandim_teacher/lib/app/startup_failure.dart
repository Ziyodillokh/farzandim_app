// Ishga tushib bo'lmadi (plagin yoki xavfsiz ombor xatosi) — bo'sh ekran o'rniga tushuntirish va «Qayta urinish».

import 'package:flutter/material.dart';

class StartupFailureApp extends StatelessWidget {
  const StartupFailureApp({required this.onRetry, super.key});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: ThemeData(brightness: Brightness.dark, colorSchemeSeed: const Color(0xFF3B6CFF)),
    home: Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  "Ilovani ishga tushirib bo'lmadi. Qayta urinib ko'ring — takrorlansa, telefonni qayta yoqing.",
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                FilledButton(
                  key: const Key('startup.retry'),
                  onPressed: onRetry,
                  child: const Text('Qayta urinish'),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
