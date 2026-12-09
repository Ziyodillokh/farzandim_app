// Erta ketish (E20) va «Sababli» arizalar (E24) ekranlarining umumiy qismlari: qaror tugmalari juftligi va yuklash
// xatosi (izoh + «Qayta urinish»).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Ikki tugma: yonma-yon (asosiysi o'ngda, kengroq — kanvasdagidek); katta shriftda ustma-ust (asosiysi tepada), har
/// biri to'liq kenglikda — yozuv qisqarib qolmaydi.
class ButtonPair extends StatelessWidget {
  const ButtonPair({required this.secondary, required this.primary, super.key});

  final Widget secondary;
  final Widget primary;

  @override
  Widget build(BuildContext context) {
    if (usesLargeText(context)) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [primary, const SizedBox(height: 10), secondary],
      );
    }
    return Row(
      children: [
        Expanded(flex: 10, child: secondary),
        const SizedBox(width: 12),
        Expanded(flex: 14, child: primary),
      ],
    );
  }
}

/// Ro'yxat yuklanmadi: sababi va «Qayta urinish» (`<prefix>.error`, `<prefix>.retry`).
List<Widget> loadFailedChildren(
  String keyPrefix,
  Object? error, {
  required String fallback,
  required Future<void> Function() onRetry,
}) => [
  GNote(
    key: Key('$keyPrefix.error'),
    kind: GNoteKind.warn,
    text: error is ApiFailure ? failureText(error) : fallback,
  ),
  GButton(key: Key('$keyPrefix.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: onRetry),
];
