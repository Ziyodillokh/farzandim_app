// Jadval ekranlarining tasdiq varag'i: ikkala tugma yozuvi ham aniq («Saqlamasdan chiqish» / «Qolish») — «Bekor qilish»
// ikki ma'noda ishlatilmaydi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart' show ManageSheetHeader;
import 'package:flutter/material.dart';

/// `true` — tasdiqlandi; yopilsa yoki [cancelLabel] — `false`.
Future<bool> showTimetableConfirm(
  BuildContext context, {
  required String keyName,
  required String title,
  required String text,
  required String confirmLabel,
  required String cancelLabel,
  required GIconData icon,
  bool danger = true,
}) async {
  final confirmed = await showGSheet<bool>(
    context,
    builder: (sheetContext) => Column(
      key: Key('$keyName.sheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ManageSheetHeader(title: title, subtitle: text),
        const SizedBox(height: 18),
        GButton(
          key: Key('$keyName.confirm'),
          label: confirmLabel,
          icon: icon,
          kind: danger ? GButtonKind.sos : GButtonKind.primary,
          onPressed: () => Navigator.of(sheetContext).pop(true),
        ),
        const SizedBox(height: 10),
        GButton(
          key: Key('$keyName.cancel'),
          label: cancelLabel,
          kind: GButtonKind.ghost,
          onPressed: () => Navigator.of(sheetContext).pop(false),
        ),
      ],
    ),
  );
  return confirmed ?? false;
}
