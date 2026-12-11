// «Hisobotlar» (TZ U61, dizayn D17): hafta / oy / chorak — davomat (oldingi teng davrga nisbatan farq bilan), e'tibor
// talab sinflar va kayfiyat (faqat maktab bo'yicha umumiy; 10 dan kam javobda ko'rsatkich yo'q — server raqamlarni
// bermaydi). «Ustoz kafolati»: o'qituvchi bo'yicha son yo'q. «Excel» — joriy ko'rinish ilovaning o'zida `.xlsx` bo'lib
// yasaladi va tizimning «Ulashish» oynasiga beriladi; xato — sahifada izoh (SnackBar emas).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/export/file_sharer.dart';
import 'package:farzandim_teacher/core/export/xlsx_writer.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/report_export.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_segments.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_top_bar.dart';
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
  final GlobalKey _excelAnchor = GlobalKey();
  ReportPeriod _period = ReportPeriod.week;
  bool _exporting = false;
  bool _exportFailed = false;

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderManage);

  Future<void> _refresh() async {
    ref.invalidate(leaderReportProvider(_period));
    try {
      await ref.read(leaderReportProvider(_period).future);
    } on ApiFailure {
      return;
    }
  }

  void _selectPeriod(ReportPeriod period) => setState(() {
    _period = period;
    _exportFailed = false;
  });

  /// Ekrandagi hisobot (shu davr) — `.xlsx`; «Ulashish» oynasi iPad'da tugmaga bog'lanadi.
  Future<void> _export(LeaderReport report) async {
    final box = _excelAnchor.currentContext?.findRenderObject();
    final origin = box is RenderBox && box.hasSize ? box.localToGlobal(Offset.zero) & box.size : null;
    final sharer = ref.read(fileSharerProvider);
    setState(() {
      _exporting = true;
      _exportFailed = false;
    });
    var failed = false;
    try {
      await sharer.share(
        encodeXlsx(reportSheet(report)),
        fileName: reportFileName(report),
        mimeType: xlsxMimeType,
        origin: origin,
      );
    } on Exception {
      failed = true;
    }
    if (!mounted) return;
    setState(() {
      _exporting = false;
      _exportFailed = failed;
    });
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(leaderReportProvider(_period));
    // Faqat ekranda turgan, yangi yuklangan hisobot (yuklanish yoki xatoda eski qiymat ulashilmaydi).
    final report = value.isLoading || value.hasError ? null : value.valueOrNull;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: ManageTopBar(
          title: 'Hisobotlar',
          onBack: _close,
          action: KeyedSubtree(
            key: _excelAnchor,
            child: GButton(
              key: const Key('reports.excel'),
              label: 'Excel',
              icon: GIcons.downloadSimple,
              kind: GButtonKind.ghost,
              size: GButtonSize.md,
              expand: false,
              loading: _exporting,
              onPressed: report == null ? null : () => _export(report),
            ),
          ),
        ),
        children: [
          LeaderSegments<ReportPeriod>(
            key: const Key('reports.period'),
            options: ReportPeriod.values,
            selected: _period,
            onChanged: _selectPeriod,
            labelOf: periodLabel,
            keyOf: (period) => period.name,
          ),
          if (_exportFailed)
            const GNote(
              key: Key('reports.export.error'),
              kind: GNoteKind.warn,
              text: "Excel faylni ulashib bo'lmadi. Qayta urinib ko'ring.",
            ),
          ...leaderStateChildren<LeaderReport>(
            value: value,
            keyPrefix: 'reports',
            generatedAt: (report) => report.generatedAt,
            onRetry: () async => ref.invalidate(leaderReportProvider(_period)),
            content: _content,
          ),
        ],
      ),
    );
  }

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
          ReportAttendanceCard(attendance: attendance, period: report.period, trend: report.trend),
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
