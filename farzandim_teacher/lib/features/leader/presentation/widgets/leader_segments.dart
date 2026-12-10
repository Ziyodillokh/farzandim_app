// Bo'limlar almashtirgichi (dizayn D06 `.seg`): sig'sa — bitta qatorda, har bo'lak kengligi yozuviga qarab («Rahbariyatga
// · 2» kengroq); katta shriftda yoki sig'masa — tugmachalar, sig'magani keyingi qatorga tushadi (yozuv kesilmaydi).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:flutter/material.dart';

const _segmentOn = Color(0x384F86FF);
const _segmentOnBorder = Color(0x738CB4FF);
const _segmentOff = Color(0xFFB4C0DA);

class LeaderSegments<T> extends StatelessWidget {
  const LeaderSegments({
    required this.options,
    required this.selected,
    required this.onChanged,
    required this.labelOf,
    required this.keyOf,
    super.key,
  });

  final List<T> options;
  final T selected;
  final ValueChanged<T> onChanged;
  final String Function(T option) labelOf;

  /// Har bo'lakning test va ekran o'quvchi uchun nomi: `segment.<keyOf>`.
  final String Function(T option) keyOf;

  static const double _labelPad = 12;
  static const double _gap = 4;
  static const double _outer = 4;

  static TextStyle _style({required bool on}) =>
      GText.onest(14, weight: FontWeight.w600, color: on ? GColors.white : _segmentOff);

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final widths = [for (final option in options) _labelWidth(context, labelOf(option)) + 2 * _labelPad];
      final needed = widths.fold<double>(0, (sum, width) => sum + width) + _gap * (options.length - 1) + 2 * _outer + 2;
      return !usesLargeText(context) && needed <= constraints.maxWidth ? _row(widths) : _wrap(constraints.maxWidth);
    },
  );

  double _labelWidth(BuildContext context, String label) {
    final painter = TextPainter(
      text: TextSpan(text: label, style: _style(on: true)),
      textDirection: Directionality.of(context),
      textScaler: MediaQuery.textScalerOf(context),
      maxLines: 1,
    )..layout();
    final width = painter.width;
    painter.dispose();
    return width;
  }

  Widget _row(List<double> widths) => Container(
    padding: const EdgeInsets.all(_outer),
    decoration: BoxDecoration(
      color: GColors.fieldFill,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: const Color(0x14FFFFFF)),
    ),
    child: Row(
      children: [
        for (final (index, option) in options.indexed) ...[
          if (index > 0) const SizedBox(width: _gap),
          Expanded(
            flex: widths[index].round(),
            child: _segment(option, fixedHeight: true),
          ),
        ],
      ],
    ),
  );

  Widget _wrap(double maxWidth) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (final option in options)
        ConstrainedBox(
          constraints: BoxConstraints(maxWidth: maxWidth),
          child: _segment(option, fixedHeight: false),
        ),
    ],
  );

  Widget _segment(T option, {required bool fixedHeight}) {
    final on = option == selected;
    final label = labelOf(option);
    return GPressable(
      key: Key('segment.${keyOf(option)}'),
      onTap: () => onChanged(option),
      selected: on,
      exclusive: true,
      semanticLabel: label,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        height: fixedHeight ? 44 : null,
        constraints: fixedHeight ? null : const BoxConstraints(minHeight: 44),
        padding: EdgeInsets.symmetric(horizontal: fixedHeight ? 4 : 16, vertical: fixedHeight ? 0 : 8),
        alignment: fixedHeight ? Alignment.center : null,
        decoration: BoxDecoration(
          color: on ? _segmentOn : (fixedHeight ? null : GColors.fieldFill),
          borderRadius: BorderRadius.circular(GRadius.segment),
          border: Border.all(
            color: on
                ? _segmentOnBorder
                : fixedHeight
                ? const Color(0x00FFFFFF)
                : const Color(0x14FFFFFF),
          ),
        ),
        child: Text(
          label,
          maxLines: fixedHeight ? 1 : null,
          softWrap: !fixedHeight,
          textAlign: TextAlign.center,
          style: _style(on: on),
        ),
      ),
    );
  }
}
