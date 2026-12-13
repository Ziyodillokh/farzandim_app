// Hafta kunlari tanlagichi (jadval va «Haftalik jadval»): teng kenglikdagi katakchalar — qisqa kun nomi va ostida
// izoh (sana yoki dars soni). Belgi nuqtasi: saqlanmagan o'zgarish (ko'k) yoki xato (qizil). Katta shriftda yozuv
// katakka sig'guncha kichrayadi — so'z bo'linmaydi, qirqilmaydi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

enum DayMark { none, changed, error }

typedef DayChip = ({String id, String label, String caption, String semantic, DayMark mark, bool muted});

class DaySelector extends StatelessWidget {
  const DaySelector({
    required this.days,
    required this.selected,
    required this.onSelect,
    required this.keyPrefix,
    super.key,
  });

  final List<DayChip> days;
  final String selected;
  final ValueChanged<String> onSelect;

  /// Har katakning test nomi: `<keyPrefix>.<id>`.
  final String keyPrefix;

  static const _gap = 6.0;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (final (index, day) in days.indexed) ...[
        if (index > 0) const SizedBox(width: _gap),
        Expanded(child: _chip(day)),
      ],
    ],
  );

  Widget _chip(DayChip day) {
    final on = day.id == selected;
    final markColor = switch (day.mark) {
      DayMark.none => null,
      DayMark.changed => GColors.sky,
      DayMark.error => GHue.rose.icon,
    };
    return GPressable(
      key: Key('$keyPrefix.${day.id}'),
      onTap: () => onSelect(day.id),
      selected: on,
      exclusive: true,
      haptic: true,
      semanticLabel: day.semantic,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        constraints: const BoxConstraints(minHeight: 58),
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          gradient: on
              ? const LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x524F86FF), Color(0x1F4F86FF)],
                )
              : null,
          color: on ? null : GColors.fieldFill,
          border: Border.all(color: on ? const Color(0x998CB4FF) : const Color(0x17FFFFFF)),
        ),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      day.label,
                      maxLines: 1,
                      style: GText.onest(
                        14,
                        weight: FontWeight.w700,
                        color: on ? GColors.white : (day.muted ? GColors.textFaint : GColors.textLabel),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      day.caption,
                      maxLines: 1,
                      style: GText.onest(11.5, weight: FontWeight.w600, color: on ? GColors.link : GColors.textFaint),
                    ),
                  ],
                ),
              ),
            ),
            if (markColor != null)
              Positioned(
                top: -2,
                right: 0,
                child: Container(
                  key: Key('$keyPrefix.${day.id}.mark'),
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: markColor),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
