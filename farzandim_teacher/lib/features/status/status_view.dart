// To'siq ekranlari andozasi (dizayn E31): halqalar ichida belgi, sarlavha, izoh va pastda amallar. Ishlatiladi:
// to'siq (vakolat yo'q, maktab to'xtatilgan…), majburiy yangilash, ishga tushmagan ilova.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class StatusView extends StatelessWidget {
  const StatusView({
    required this.icon,
    required this.title,
    required this.message,
    super.key,
    this.hue = GHue.slate,
    this.details,
    this.actions = const [],
  });

  final GIconData icon;
  final String title;
  final String message;
  final GHue hue;

  /// Izoh ostidagi qo'shimcha (masalan do'kon havolasi).
  final Widget? details;

  /// Pastdagi tugmalar — birinchisi asosiy.
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final details = this.details;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        dock: actions.isEmpty
            ? null
            : Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (index, action) in actions.indexed) ...[if (index > 0) const SizedBox(height: 10), action],
                ],
              ),
        body: Center(
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                _Rings(
                  child: GTile(icon: icon, hue: hue, size: 64),
                ),
                const SizedBox(height: 28),
                Text(title, textAlign: TextAlign.center, style: GText.h2),
                const SizedBox(height: 10),
                Text(message, textAlign: TextAlign.center, style: GText.caption),
                if (details != null) ...[const SizedBox(height: 16), details],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Belgi atrofidagi ikki xira halqa (dizayn E31).
class _Rings extends StatelessWidget {
  const _Rings({required this.child});

  final Widget child;

  static const _outer = 150.0;
  static const _inner = 104.0;
  static const _ring = Color(0x14FFFFFF);

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SizedBox.square(
      dimension: _outer,
      child: Stack(
        alignment: Alignment.center,
        children: [
          for (final size in const [_outer, _inner])
            Container(
              width: size,
              height: size,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: _ring),
              ),
            ),
          child,
        ],
      ),
    ),
  );
}
