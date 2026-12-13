// Jadval qatori (sinf jadvali va «Haftalik jadval»): chapda dars raqami va vaqti, o'rtada fan va izoh (o'qituvchi /
// xona yoki xato), o'ngda belgi. Fan va izoh bitta qatorda, sig'masa «…»; vaqt ustunga sig'guncha kichrayadi — «08:00»
// bo'linmaydi. Katta shriftda vaqt tepaga chiqadi, fan va izoh butun kenglikda — ikki qatorgacha.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot;
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:flutter/material.dart';

class TimetableRow extends StatelessWidget {
  const TimetableRow({
    required this.periodNo,
    required this.start,
    required this.end,
    required this.title,
    required this.subtitle,
    super.key,
    this.muted = false,
    this.subtitleIsError = false,
    this.trailing,
    this.onTap,
  });

  final int periodNo;
  final String start;
  final String end;
  final String title;
  final String subtitle;

  /// Bo'sh dars — xira yozuv.
  final bool muted;
  final bool subtitleIsError;
  final Widget? trailing;
  final VoidCallback? onTap;

  static const _timeWidth = 54.0;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final row = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 64),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: large ? _stacked() : _inline(),
      ),
    );
    final label = '${periodLabel(periodNo)}, ${timeRange(start, end)}. $title. $subtitle';
    if (onTap == null) {
      return Semantics(
        container: true,
        label: label,
        child: ExcludeSemantics(child: row),
      );
    }
    return GPressable(onTap: onTap, semanticLabel: label, pressedScale: .985, child: row);
  }

  /// Oddiy shrift: vaqt ustuni chapda, belgi o'ngda.
  Widget _inline() => Row(
    children: [
      SizedBox(
        width: _timeWidth,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(periodLabel(periodNo), maxLines: 1, softWrap: false, style: GText.meta),
              Text(start, maxLines: 1, softWrap: false, style: GText.display(14)),
              Text(end, maxLines: 1, softWrap: false, style: GText.caption),
            ],
          ),
        ),
      ),
      const SizedBox(width: 12),
      Expanded(child: _texts(1)),
      if (trailing case final widget?) ...[const SizedBox(width: 10), widget],
    ],
  );

  /// Katta shrift: vaqt va belgi tepada (belgi sig'masa — keyingi qatorga), fan va izoh butun kenglikda (uzun so'z
  /// ustunga siqilmaydi).
  Widget _stacked() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      Wrap(
        spacing: 10,
        runSpacing: 6,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text('${periodLabel(periodNo)}$dot${timeRange(start, end)}', style: GText.meta),
          ?trailing,
        ],
      ),
      const SizedBox(height: 4),
      _texts(2),
    ],
  );

  Widget _texts(int lines) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(
        title,
        maxLines: lines,
        overflow: TextOverflow.ellipsis,
        style: muted ? GText.itemTitle.copyWith(color: GColors.textFaint) : GText.itemTitle,
      ),
      const SizedBox(height: 2),
      Text(
        subtitle,
        maxLines: lines,
        overflow: TextOverflow.ellipsis,
        style: subtitleIsError ? GText.error : GText.caption,
      ),
    ],
  );
}
