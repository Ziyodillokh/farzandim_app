// Rahbar ekranlarining umumiy qismlari: holat (yuklanmoqda, xato, eski ma'lumot), davomat chizig'i va belgilari.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Ekran holati: ma'lumot bo'lsa — [content] (yangilash xato bersa — tepada «ma'lumot 10:13 holatida»; javobda vaqt
/// bo'lmasa — [generatedAt] siz, «oxirgi ma'lumot»), birinchi yuklash xato bersa — tushunarli xabar va «Qayta urinish»,
/// aks holda — kutish belgisi.
List<Widget> leaderStateChildren<T>({
  required AsyncValue<T> value,
  required String keyPrefix,
  required List<Widget> Function(T data) content,
  required Future<void> Function() onRetry,
  DateTime Function(T data)? generatedAt,
}) {
  final data = value.valueOrNull;
  final error = value.hasError && !value.isLoading ? value.error : null;
  if (data != null) {
    return [
      if (error != null)
        LeaderStaleNote(key: Key('$keyPrefix.stale'), error: error, generatedAt: generatedAt?.call(data)),
      ...content(data),
    ];
  }
  if (error != null) {
    return [
      GNote(
        key: Key('$keyPrefix.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureText(error) : "Ma'lumotni yuklab bo'lmadi. Qayta urinib ko'ring.",
      ),
      GButton(key: Key('$keyPrefix.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: onRetry),
    ];
  }
  return const [LeaderLoading()];
}

/// Yangilab bo'lmadi — oxirgi ma'lumot va uning vaqti (D03: «Internet yo'q → oxirgi ma'lumot + vaqt»); vaqt
/// noma'lum bo'lsa — «oxirgi ma'lumot ko'rsatilmoqda».
class LeaderStaleNote extends StatelessWidget {
  const LeaderStaleNote({required this.error, super.key, this.generatedAt});

  final Object error;
  final DateTime? generatedAt;

  @override
  Widget build(BuildContext context) {
    final cause = error is NetworkFailure ? "Internet yo'q" : "Yangilab bo'lmadi";
    final at = generatedAt;
    return GNote(
      kind: GNoteKind.warn,
      icon: GIcons.wifiSlash,
      text: at == null
          ? "$cause — oxirgi ma'lumot ko'rsatilmoqda."
          : "$cause — ma'lumot ${tashkentClock(at)} holatida.",
    );
  }
}

class LeaderLoading extends StatelessWidget {
  const LeaderLoading({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.all(32),
    child: Center(child: CircularProgressIndicator()),
  );
}

/// Rangli nuqta (belgilar uchun).
class LeaderDot extends StatelessWidget {
  const LeaderDot({required this.color, super.key, this.size = 9});

  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(shape: BoxShape.circle, color: color),
  );
}

/// Belgilar: «● 604 vaqtida». Har biri bitta qatorda — sig'masa, kichrayadi (bo'linmaydi).
class CountsLegend extends StatelessWidget {
  const CountsLegend({required this.parts, super.key, this.withCounts = true});

  final List<CountPart> parts;

  /// `false` — faqat yorliq («Keldi»), son chiziqda.
  final bool withCounts;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 14,
    runSpacing: 6,
    children: [
      for (final part in parts)
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            LeaderDot(color: part.color),
            const SizedBox(width: 6),
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  withCounts ? '${part.count} ${part.label}' : part.label,
                  maxLines: 1,
                  softWrap: false,
                  style: GText.onest(withCounts ? 14 : 13, color: GColors.textBody),
                ),
              ),
            ),
          ],
        ),
    ],
  );
}

/// Davomat chizig'i (D04): keldi (yashil), kechikdi, sababli, kelmadi; belgilanmaganlar — kulrang iz.
class CountsBar extends StatelessWidget {
  const CountsBar({required this.counts, super.key});

  final DayCounts counts;

  @override
  Widget build(BuildContext context) {
    final segments = [
      (counts.present + counts.leftEarly, presentColor),
      (counts.late, lateColor),
      (counts.excused, excusedColor),
      (counts.absent, absentColor),
    ].where((segment) => segment.$1 > 0).toList();
    return ExcludeSemantics(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(4),
        child: SizedBox(
          height: 8,
          child: ColoredBox(
            color: const Color(0x14FFFFFF),
            child: Row(
              children: [
                for (final (index, (count, color)) in segments.indexed) ...[
                  if (index > 0) const SizedBox(width: 2),
                  Expanded(
                    flex: count,
                    child: ColoredBox(color: color),
                  ),
                ],
                if (counts.pending > 0) Spacer(flex: counts.pending),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Foiz: 90% dan past — to'q sariq (D04); hech kim belgilanmagan — «—».
class RateText extends StatelessWidget {
  const RateText({required this.rate, super.key, this.size = 20, this.maxWidth = 76});

  final int? rate;
  final double size;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    final value = rate;
    final color = value == null
        ? GColors.textFaint
        : value < lowRate
        ? lateColor
        : GColors.text;
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: maxWidth),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerRight,
        child: Text(rateText(value), maxLines: 1, softWrap: false, style: GText.display(size).copyWith(color: color)),
      ),
    );
  }
}

/// «9-A» — qat'iy o'lchamdagi belgi ichida: shrift kattalashsa kichrayadi, qatorga bo'linmaydi.
class ClassBadge extends StatelessWidget {
  const ClassBadge({required this.name, super.key});

  final String name;

  @override
  Widget build(BuildContext context) => Container(
    width: 52,
    height: 48,
    padding: const EdgeInsets.symmetric(horizontal: 6),
    decoration: BoxDecoration(
      color: GColors.fieldFill,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0x1AFFFFFF)),
    ),
    alignment: Alignment.center,
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(name, maxLines: 1, softWrap: false, style: GText.display(15)),
    ),
  );
}
