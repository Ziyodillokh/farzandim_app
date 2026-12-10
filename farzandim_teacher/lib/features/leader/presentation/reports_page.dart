// «Hisobotlar» (TZ U61, dizayn D17): hafta / oy / chorak — davomat, e'tibor talab sinflar va kayfiyat (faqat maktab
// bo'yicha umumiy; 10 dan kam javobda ko'rsatkich yo'q — server raqamlarni bermaydi). «Ustoz kafolati»: o'qituvchi
// bo'yicha son yo'q. Excel — backendda yuklab olish yo'li yo'q, shu sababli tugma ham yo'q.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_segments.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/report_parts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderReportsPage extends ConsumerStatefulWidget {
  const LeaderReportsPage({super.key});

  @override
  ConsumerState<LeaderReportsPage> createState() => _LeaderReportsPageState();
}

class _LeaderReportsPageState extends ConsumerState<LeaderReportsPage> {
  ReportPeriod _period = ReportPeriod.week;

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderManage);

  Future<void> _refresh() async {
    ref.invalidate(leaderReportProvider(_period));
    try {
      await ref.read(leaderReportProvider(_period).future);
    } on ApiFailure {
      return;
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: GColors.bg,
    body: GScreen(
      onRefresh: _refresh,
      top: GTopBar(
        title: 'Hisobotlar',
        leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
      ),
      children: [
        LeaderSegments<ReportPeriod>(
          key: const Key('reports.period'),
          options: ReportPeriod.values,
          selected: _period,
          onChanged: (period) => setState(() => _period = period),
          labelOf: periodLabel,
          keyOf: (period) => period.name,
        ),
        ...leaderStateChildren<LeaderReport>(
          value: ref.watch(leaderReportProvider(_period)),
          keyPrefix: 'reports',
          generatedAt: (report) => report.generatedAt,
          onRetry: () async => ref.invalidate(leaderReportProvider(_period)),
          content: _content,
        ),
      ],
    ),
  );

  List<Widget> _content(LeaderReport report) {
    final attendance = report.attendance;
    final care = report.care;
    return [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(periodRangeText(report), key: const Key('reports.range'), style: GText.itemTitle),
          const SizedBox(height: 2),
          Text(reportBasisText(report), style: GText.caption),
        ],
      ),
      if (attendance != null)
        if (attendance.isEmpty)
          const GNote(
            key: Key('reports.attendance.empty'),
            kind: GNoteKind.plain,
            icon: GIcons.calendarBlank,
            text: 'Bu davrda davomat belgilanmagan — foiz hisoblanmaydi.',
          )
        else
          ReportAttendanceCard(attendance: attendance),
      if (attendance != null && !attendance.isEmpty) _attention(report.attentionClasses),
      if (care != null) _care(care),
    ];
  }

  Widget _attention(List<AttentionClass> classes) => GSection(
    title: classes.isEmpty ? "E'tibor talab" : "E'tibor talab · ${classes.length}",
    child: classes.isEmpty
        ? const GNote(
            key: Key('reports.attention.empty'),
            kind: GNoteKind.ok,
            text: "Davomati past yoki ota-onalari kam ulangan sinf yo'q.",
          )
        : GList(
            key: const Key('reports.attention'),
            children: [
              for (final item in classes) AttentionClassRow(key: Key('reports.class.${item.classId}'), item: item),
            ],
          ),
  );

  Widget _care(ReportCare care) => GSection(
    title: 'Kayfiyat · umumiy',
    child: care.surveys == 0
        ? const GNote(
            key: Key('reports.care.none'),
            kind: GNoteKind.plain,
            icon: GIcons.smiley,
            text: "Bu davrda so'rovnoma o'tkazilmagan.",
          )
        : care.tooFewAnswers
        ? const GNote(
            key: Key('reports.care.few'),
            kind: GNoteKind.plain,
            icon: GIcons.eyeSlash,
            text: "Javoblar kam (10 tadan kam) — ismsizlik saqlansin deb kayfiyat ko'rsatilmaydi.",
          )
        : ReportCareCard(care: care),
  );
}
