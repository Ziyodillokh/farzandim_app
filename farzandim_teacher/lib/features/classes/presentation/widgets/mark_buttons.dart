// Davomat tugmalari (E18): Keldi · Kechikdi · Kelmadi · Sababli, har biri ≥ 56 dp. Katta shriftda 2 × 2 joylanadi
// (to'rttasi bir qatorda yozuvlarni kesib yuborardi). Tuzatish varag'ida ham shular — tanlangani ajralib turadi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';

class MarkButtons extends StatelessWidget {
  const MarkButtons({
    required this.keyPrefix,
    required this.onSelected,
    super.key,
    this.selected,
    this.unavailable,
    this.enabled = true,
  });

  /// Test va ekran o'quvchi uchun: `mark.<studentId>` → `mark.<studentId>.present`.
  final String keyPrefix;
  final ValueChanged<AttendanceStatus> onSelected;

  /// Tanlangan holat (tuzatish varag'i).
  final AttendanceStatus? selected;

  /// Tanlab bo'lmaydigan holat (tuzatishda — hozirgisi).
  final AttendanceStatus? unavailable;
  final bool enabled;

  static const double _gap = 6;

  @override
  Widget build(BuildContext context) {
    final buttons = [
      for (final status in markableStatuses)
        _MarkButton(
          key: Key('$keyPrefix.${status.name}'),
          status: status,
          selected: status == selected,
          onTap: enabled && status != unavailable ? () => onSelected(status) : null,
        ),
    ];
    if (!usesLargeText(context)) return _row(buttons);
    return Column(
      children: [
        _row(buttons.sublist(0, 2)),
        const SizedBox(height: _gap),
        _row(buttons.sublist(2)),
      ],
    );
  }

  Widget _row(List<Widget> buttons) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < buttons.length; i++) ...[
          if (i > 0) const SizedBox(width: _gap),
          Expanded(child: buttons[i]),
        ],
      ],
    ),
  );
}

class _MarkButton extends StatelessWidget {
  const _MarkButton({required this.status, required this.selected, required this.onTap, super.key});

  final AttendanceStatus status;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final hue = status.hue;
    final enabled = onTap != null;
    final foreground = selected ? hue.icon : (enabled ? GColors.textLabel : GColors.textFaint);
    return GPressable(
      onTap: onTap,
      selected: selected,
      exclusive: true,
      semanticLabel: status.label,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 140),
        constraints: const BoxConstraints(minHeight: 56),
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(15),
          color: selected ? hue.base.withValues(alpha: .24) : GColors.fieldFill,
          border: Border.all(
            color: selected ? hue.base.withValues(alpha: .7) : const Color(0x17FFFFFF),
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            GIcon(status.icon, size: 19, color: enabled || selected ? hue.icon : GColors.textFaint),
            const SizedBox(height: 3),
            // Yozuv bitta qatorda: tor tugmada kesilmaydi, biroz kichrayadi.
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                status.label,
                maxLines: 1,
                style: GText.onest(11.5, weight: FontWeight.w600, color: foreground),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
