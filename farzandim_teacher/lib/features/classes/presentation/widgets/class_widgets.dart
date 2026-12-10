// «Sinflarim» umumiy qismlari: o'quvchi qatori (E17, E18), kelganlar halqasi (E16), katta shrift qoidasi va qisqa xabar.
//
// Ism qoidasi (egasi): ism oddiy shriftda bitta qatorda (sig'masa «…»), katta shriftda ko'pi bilan ikki qatorda; holat
// belgisi ism bilan joy talashmaydi — katta shriftda u izoh ostiga tushadi (aks holda ism harflari ustunga tushardi);
// eng uzun so'z (masalan «Nurmuhammedova») qatorga sig'masa, ism shrifti kichrayadi — so'z o'rtasidan uzilmaydi.

import 'dart:math' as math;

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:flutter/material.dart';

/// Shu shrift kattaligidan boshlab qatorlar «ustma-ust» joylanadi (belgi ism ostida, tugmalar 2 × 2).
const double largeTextScale = 1.35;

bool usesLargeText(BuildContext context) => MediaQuery.textScalerOf(context).scale(1) > largeTextScale;

/// Ism uslubi (`.li .title`).
final TextStyle studentNameStyle = GText.onest(15, weight: FontWeight.w600);

/// O'quvchi qatori: avatar, ism, izoh va o'ngda (katta shriftda — izoh ostida) holat belgisi.
class StudentRow extends StatelessWidget {
  const StudentRow({
    required this.studentId,
    required this.name,
    required this.subtitle,
    super.key,
    this.status,
    this.onTap,
    this.semanticHint,
    this.subtitleLines,
  });

  final String studentId;
  final String name;
  final String subtitle;

  /// Izoh qatorlari; `null` — 1 (katta shriftda 2). Uzun izoh (vaqt oxirida) so'z chegarasida o'tishi uchun ko'proq.
  final int? subtitleLines;

  /// O'ngdagi holat belgisi; `null` — belgisiz.
  final Widget? status;
  final VoidCallback? onTap;

  /// Bosiladigan qatorda ekran o'quvchiga nima bo'lishi («Holatni o'zgartirish»).
  final String? semanticHint;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final row = Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          StudentAvatar(studentId: studentId, name: name),
          const SizedBox(width: 12),
          Expanded(
            child: StudentTexts(
              name: name,
              subtitle: subtitle,
              below: large ? status : null,
              subtitleLines: subtitleLines,
            ),
          ),
          if (!large && status != null) ...[const SizedBox(width: 10), status!],
        ],
      ),
    );
    final content = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: row,
    );
    if (onTap == null) return MergeSemantics(child: content);
    return MergeSemantics(
      child: Semantics(
        hint: semanticHint,
        child: GPressable(onTap: onTap, pressedScale: .985, child: content),
      ),
    );
  }
}

/// Ism va izoh (va katta shriftda — ostidagi belgi).
class StudentTexts extends StatelessWidget {
  const StudentTexts({required this.name, required this.subtitle, super.key, this.below, this.subtitleLines});

  final String name;
  final String subtitle;
  final Widget? below;

  /// `null` — ism bilan bir xil (1, katta shriftda 2).
  final int? subtitleLines;

  @override
  Widget build(BuildContext context) {
    final lines = usesLargeText(context) ? 2 : 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        WordSafeText(name, style: studentNameStyle, maxLines: lines),
        const SizedBox(height: 2),
        Text(subtitle, style: GText.caption, maxLines: subtitleLines ?? lines, overflow: TextOverflow.ellipsis),
        if (below != null) ...[const SizedBox(height: 6), below!],
      ],
    );
  }
}

/// Shrift kichrayishining pastki chegarasi (asl o'lchamga nisbatan) — ota-ona ilovasidagi `SkWordSafeText` bilan bir xil.
const double _minWordShrink = 0.72;

/// Ism yoki sarlavha: ko'pi bilan [maxLines] qator, so'z o'rtasidan uzilmaydi — eng uzun so'z kenglikka sig'masa,
/// shrift asl o'lchamning 72% igacha kichrayadi (ota-ona ilovasidagi `SkWordSafeText` ko'chirmasi).
class WordSafeText extends StatelessWidget {
  const WordSafeText(this.text, {required this.style, required this.maxLines, super.key});

  final String text;
  final TextStyle style;
  final int maxLines;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) => Text(
      text,
      maxLines: maxLines,
      overflow: TextOverflow.ellipsis,
      style: wordSafeStyle(
        text,
        style,
        maxWidth: constraints.maxWidth,
        scaler: MediaQuery.textScalerOf(context),
        direction: Directionality.of(context),
      ),
    ),
  );
}

/// [style] — [text] ning eng uzun so'zi [maxWidth] ga sig'adigan qilib kichraytirilgan (kerak bo'lmasa o'zi).
TextStyle wordSafeStyle(
  String text,
  TextStyle style, {
  required double maxWidth,
  required TextScaler scaler,
  required TextDirection direction,
}) {
  final base = style.fontSize;
  final words = text.split(RegExp(r'\s+')).where((word) => word.isNotEmpty);
  if (base == null || words.isEmpty || !maxWidth.isFinite) return style;

  double widestWord(double size) {
    final painter = TextPainter(
      text: TextSpan(
        text: words.join('\n'),
        style: style.copyWith(fontSize: size),
      ),
      textDirection: direction,
      textScaler: scaler,
    )..layout();
    final width = painter.width;
    painter.dispose();
    return width;
  }

  final floor = base * _minWordShrink;
  var size = base;
  var width = widestWord(size);
  while (width > maxWidth && size > floor) {
    size = math.max(floor, math.min(size - 0.5, size * maxWidth / width));
    width = widestWord(size);
  }
  return size == base ? style : style.copyWith(fontSize: size);
}

class StudentAvatar extends StatelessWidget {
  const StudentAvatar({required this.studentId, required this.name, super.key});

  final String studentId;
  final String name;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    // Bosh harflar avatar ichida — shrift kattalashsa ham doira ichida qoladi.
    child: MediaQuery.withNoTextScaling(
      child: GAvatar(initials: initialsOf(name), hue: avatarHueOf(studentId), size: 36),
    ),
  );
}

/// Kelganlar halqasi (`.ring`): «27 / 30». [counts] `null` — ma'lumot yo'q («—»).
class AttendanceRing extends StatelessWidget {
  const AttendanceRing({super.key, this.counts, this.size = 64});

  final DayCounts? counts;
  final double size;

  static const _colors = [Color(0xFF10B981), Color(0xFF34D399)];

  @override
  Widget build(BuildContext context) {
    final value = counts;
    final progress = value == null || value.total == 0 ? 0.0 : value.came / value.total;
    return Semantics(
      label: value == null ? null : cameLabel(value),
      child: ExcludeSemantics(
        child: SizedBox.square(
          dimension: size,
          child: CustomPaint(
            painter: GProgressRingPainter(progress, stroke: 6, colors: _colors),
            child: Padding(
              padding: EdgeInsets.all(size * .22),
              // Raqam halqa ichida qoladi: shrift kattalashsa — kichrayadi, qatorga bo'linmaydi.
              child: FittedBox(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(value == null ? '—' : '${value.came}', style: GText.display(16)),
                    if (value != null) Text('/ ${value.total}', style: GText.meta),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Yuklanmoqda (ro'yxat o'rnida).
class ClassLoading extends StatelessWidget {
  const ClassLoading({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.all(32),
    child: Center(child: CircularProgressIndicator()),
  );
}

/// Qisqa xabar (409 «Yangilandi», tarmoq xatosi). Tab ichidagi sahifalarda suzuvchi menyu ustida chiqadi.
void showClassMessage(ScaffoldMessengerState messenger, String text, {double bottomInset = 0}) {
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(text),
        behavior: SnackBarBehavior.floating,
        margin: EdgeInsets.fromLTRB(16, 0, 16, 12 + bottomInset),
      ),
    );
}
