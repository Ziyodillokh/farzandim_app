// Erta ketish (E20), davomat ziddiyatlari (E23·c) va «Sababli» arizalar (E24) ekranlarining umumiy qismlari: qaror
// tugmalari juftligi, yuklash xatosi (izoh + «Qayta urinish»), varaq sarlavhasi (o'quvchi ismi) va varaq qatori.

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

/// Varaq sarlavhasi: plita, «ERTA KETISH SO'ROVI · 6-B» va o'quvchi ismi. Katta shriftda plitasiz va ixchamroq shriftda —
/// uzun ism to'liq kenglikda, so'z o'rtasidan uzilmaydi (keng Unbounded 2× da bitta so'zni ham sig'dirmaydi).
class SheetStudentHeader extends StatelessWidget {
  const SheetStudentHeader({
    required this.icon,
    required this.hue,
    required this.eyebrow,
    required this.name,
    required this.nameKey,
    super.key,
  });

  final GIconData icon;
  final GHue hue;
  final String eyebrow;
  final String name;
  final Key nameKey;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final lines = large ? 2 : 1;
    final text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          // «6-B» chiziqchada uzilmasin (2× da «… · 6-» / «B» bo'lardi): chiziqchadan keyin so'z bog'lovchi (U+2060).
          eyebrow.toUpperCase().replaceAll('-', '-\u2060'),
          style: GText.label.copyWith(color: hue.icon),
          maxLines: lines,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 4),
        WordSafeText(name, key: nameKey, style: large ? GText.h3 : GText.h2, maxLines: lines),
      ],
    );
    if (large) return text;
    return Row(
      children: [
        GTile(icon: icon, hue: hue),
        const SizedBox(width: 14),
        Expanded(child: text),
      ],
    );
  }
}

/// Varaq qatori (`.li`): ikon, izoh va qiymat; o'ngda (katta shriftda — ostida) belgi.
class SheetInfoRow extends StatelessWidget {
  const SheetInfoRow({required this.icon, required this.label, required this.value, super.key, this.trailing});

  final GIconData icon;
  final String label;
  final String value;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final trailing = this.trailing;
    return MergeSemantics(
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 60),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            children: [
              GIcon(icon, size: 20, color: GColors.textFaint),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(label, style: GText.caption),
                    const SizedBox(height: 2),
                    Text(value, style: GText.itemTitle),
                    if (large && trailing != null) ...[const SizedBox(height: 6), trailing],
                  ],
                ),
              ),
              if (!large && trailing != null) ...[const SizedBox(width: 10), trailing],
            ],
          ),
        ),
      ),
    );
  }
}
