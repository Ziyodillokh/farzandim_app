// Tanlanadigan «tabletka» (dizayn `picked()`): yangi uy ishida sinf / fan / muddat, tekshirishda qaytarish sababi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class PickChip extends StatelessWidget {
  const PickChip({required this.label, required this.selected, required this.onTap, super.key});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    selected: selected,
    semanticLabel: label,
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: DecoratedBox(
        decoration: pickedDecoration(selected: selected),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          // widthFactor: 1 — tabletka yozuv kengligida qoladi; Wrap ichida butun qatorga cho'zilmaydi.
          child: Align(
            widthFactor: 1,
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: GText.onest(14.5, weight: FontWeight.w600, color: selected ? GColors.text : GColors.textBody),
            ),
          ),
        ),
      ),
    ),
  );
}

BoxDecoration pickedDecoration({required bool selected}) => BoxDecoration(
  borderRadius: BorderRadius.circular(GRadius.field),
  gradient: selected
      ? const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0x474F86FF), Color(0x1A4F86FF)],
        )
      : null,
  color: selected ? null : const Color(0x0DFFFFFF),
  border: Border.all(color: selected ? const Color(0x9996B9FF) : const Color(0x1AFFFFFF), width: selected ? 1.5 : 1),
);
