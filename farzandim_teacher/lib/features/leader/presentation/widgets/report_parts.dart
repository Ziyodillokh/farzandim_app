// Hisobotlar (D17) qismlari: davomat kartasi (hafta kunlari ustunlari), e'tibor talab sinf qatori va kayfiyat. «Ustoz
// kafolati»: sinf qatorida o'qituvchi ismi yo'q — faqat sinf, sabab va foiz; kayfiyat — faqat maktab bo'yicha umumiy.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart'
    show classLabel, decimalPercentText, deltaKind, lateColor, lowRate, rateText, signedPercentText;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show ClassBadge, RateText;
import 'package:flutter/material.dart';

/// Davomat: o'rtacha foiz (0,1 aniqlikda — server bersa), oldingi teng davrga nisbatan farq, belgilar soni va hafta
/// kunlari bo'yicha ustunlar. Farq faqat ikki tomoni ham bor bo'lsa ko'rsatiladi.
class ReportAttendanceCard extends StatelessWidget {
  const ReportAttendanceCard({required this.attendance, required this.period, this.trend, super.key});

  final ReportAttendance attendance;
  final ReportPeriod period;
  final ReportAttendanceTrend? trend;

  @override
  Widget build(BuildContext context) {
    final delta = trend?.delta;
    final chip = delta == null ? null : _DeltaChip(delta: delta, period: period);
    final large = usesLargeText(context);
    return GGlass(
      key: const Key('reports.attendance'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text("Davomat · o'rtacha", style: GText.caption),
                    const SizedBox(height: 4),
                    _AverageRate(key: const Key('reports.rate'), rate: attendance.rate, precise: trend?.rate),
                  ],
                ),
              ),
              if (chip != null && !large) ...[const SizedBox(width: 12), chip],
            ],
          ),
          if (chip != null && large) ...[
            const SizedBox(height: 8),
            Align(alignment: Alignment.centerLeft, child: chip),
          ],
          const SizedBox(height: 4),
          Text(attendanceMarksLine(attendance), key: const Key('reports.marks'), style: GText.caption),
          if (attendance.byWeekday.isNotEmpty) ...[
            const SizedBox(height: 16),
            _WeekdayBars(days: attendance.byWeekday),
          ],
        ],
      ),
    );
  }
}

/// «94,3%» (server aniq foiz bersa), aks holda butun «94%». Past davomat — to'q sariq.
class _AverageRate extends StatelessWidget {
  const _AverageRate({required this.rate, this.precise, super.key});

  final int rate;
  final double? precise;

  @override
  Widget build(BuildContext context) {
    final value = precise;
    return FittedBox(
      fit: BoxFit.scaleDown,
      alignment: Alignment.centerLeft,
      child: Text(
        value == null ? rateText(rate) : decimalPercentText(value),
        maxLines: 1,
        softWrap: false,
        style: GText.display(26).copyWith(color: rate < lowRate ? lateColor : GColors.text),
      ),
    );
  }
}

/// «+1,2%» — yashil, «−0,8%» — to'q sariq; ekran o'quvchi nima bilan solishtirilganini ham eshitadi.
class _DeltaChip extends StatelessWidget {
  const _DeltaChip({required this.delta, required this.period});

  final double delta;
  final ReportPeriod period;

  @override
  Widget build(BuildContext context) {
    final kind = deltaKind(delta);
    return Semantics(
      label: '${signedPercentText(delta)} ${comparedToText(period)}',
      excludeSemantics: true,
      child: GChip(
        key: const Key('reports.delta'),
        label: signedPercentText(delta),
        kind: kind,
        icon: kind == GChipKind.ok ? GIcons.chartLineUp : null,
      ),
    );
  }
}

const double _barMax = 64;
const double _barMin = 10;

/// Hafta kunlari ustunlari: farq ko'rinsin deb shkala eng past kundan 10 band pastdan boshlanadi.
class _WeekdayBars extends StatelessWidget {
  const _WeekdayBars({required this.days});

  final List<WeekdayRate> days;

  @override
  Widget build(BuildContext context) {
    final lowest = days.map((day) => day.rate).reduce((a, b) => a < b ? a : b);
    final floor = (lowest - 10).clamp(0, 80);
    return Row(
      key: const Key('reports.weekdays'),
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        for (final (index, day) in days.indexed) ...[
          if (index > 0) const SizedBox(width: 8),
          Expanded(
            child: _Bar(day: day, floor: floor),
          ),
        ],
      ],
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar({required this.day, required this.floor});

  final WeekdayRate day;
  final int floor;

  @override
  Widget build(BuildContext context) {
    final low = day.rate < lowRate;
    final share = ((day.rate - floor) / (100 - floor)).clamp(0.0, 1.0);
    return Semantics(
      label: '${weekdayShort(day.weekday)} ${rateText(day.rate)}',
      excludeSemantics: true,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _fitted(
            rateText(day.rate),
            GText.onest(12, weight: FontWeight.w600, color: low ? lateColor : GColors.textLabel),
          ),
          const SizedBox(height: 6),
          Container(
            height: _barMin + share * (_barMax - _barMin),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(10),
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: low
                    ? [GHue.orange.icon, GHue.orange.base.withValues(alpha: .55)]
                    : const [Color(0xFF4F86FF), Color(0xFF2F5BEA)],
              ),
            ),
          ),
          const SizedBox(height: 6),
          _fitted(weekdayShort(day.weekday), GText.onest(12, color: GColors.textFaint)),
        ],
      ),
    );
  }

  static Widget _fitted(String text, TextStyle style) => FittedBox(
    fit: BoxFit.scaleDown,
    child: Text(text, maxLines: 1, softWrap: false, style: style),
  );
}

/// E'tibor talab sinf: belgi, sabab(lar) va davr davomati.
class AttentionClassRow extends StatelessWidget {
  const AttentionClassRow({required this.item, super.key});

  final AttentionClass item;

  @override
  Widget build(BuildContext context) => GListItem(
    leading: ClassBadge(name: classLabel(item.className)),
    title: attentionReasonText(item),
    trailing: RateText(rate: item.attendanceRate, size: 18),
  );
}

/// Kayfiyat (≥ 10 javob): ko'rsatkich, javoblar va ishtirok; ism yo'q. Katta shriftda «Ismsiz» izohga tushadi (sarlavha
/// so'z o'rtasidan uzilmasin).
class ReportCareCard extends StatelessWidget {
  const ReportCareCard({required this.care, super.key});

  final ReportCare care;

  @override
  Widget build(BuildContext context) {
    final wellbeing = care.wellbeing;
    final large = usesLargeText(context);
    final subtitle = [careLine(care), if (large) 'ismsiz'].where((part) => part.isNotEmpty).join(' · ');
    return GList(
      key: const Key('reports.care'),
      children: [
        GListItem(
          leading: const GTile(icon: GIcons.smiley, hue: GHue.teal, size: 40),
          title: wellbeing == null ? "Ko'rsatkich yo'q" : wellbeingText(wellbeing),
          subtitle: subtitle.isEmpty ? null : subtitle,
          trailing: large ? null : const GChip(label: 'Ismsiz', icon: GIcons.eyeSlash),
        ),
      ],
    );
  }
}
