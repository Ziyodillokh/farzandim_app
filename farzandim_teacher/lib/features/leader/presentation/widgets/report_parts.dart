// Hisobotlar (D17) qismlari: davomat kartasi (hafta kunlari ustunlari), e'tibor talab sinf qatori va kayfiyat. «Ustoz
// kafolati»: sinf qatorida o'qituvchi ismi yo'q — faqat sinf, sabab va foiz; kayfiyat — faqat maktab bo'yicha umumiy.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart'
    show classLabel, lateColor, lowRate, rateText;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show ClassBadge, RateText;
import 'package:flutter/material.dart';

/// Davomat: o'rtacha foiz, belgilar soni va hafta kunlari bo'yicha ustunlar.
class ReportAttendanceCard extends StatelessWidget {
  const ReportAttendanceCard({required this.attendance, super.key});

  final ReportAttendance attendance;

  @override
  Widget build(BuildContext context) => GGlass(
    key: const Key('reports.attendance'),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(child: Text("Davomat · o'rtacha", style: GText.caption)),
            const SizedBox(width: 12),
            RateText(key: const Key('reports.rate'), rate: attendance.rate, size: 26, maxWidth: 110),
          ],
        ),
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
