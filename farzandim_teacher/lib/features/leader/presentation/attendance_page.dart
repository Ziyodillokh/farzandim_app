// «Davomat» (TZ U54, dizayn D04): butun maktab bugun. Uch bo'lim:
// - «Sinflar» — yig'ma chiziq va sinflar server tartibida (kechikkan yo'qlama tepada, keyin eng past foiz; hech kim
//   belgilanmagan sinf — oxirida, «—»). Sinf bosilsa — kim yo'q (D05);
// - «Kechikdi · 14» / «Kelmadi · 21» — bugun kechikkan yoki kelmagan o'quvchilar butun maktab bo'yicha (sinf, keyin ism),
//   sahifalab; qatorda sinf va kelgan vaqti yoki oilaga xabar. Qator — o'quvchi kartasiga (D15).
//
// «Ustoz kafolati»: sinf qatorida sinf rahbari ismi yo'q; «Yo'qlama kutilmoqda» — faqat sinf darajasida, vaqtsiz; kim
// belgilagani hech qayerda yo'q.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show StudentRow, usesLargeText;
import 'package:farzandim_teacher/features/leader/application/leader_attendance_lists.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_segments.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart'
    show LeaderMoreButton, leaderListChildren;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum _View { classes, late, absent }

class LeaderAttendancePage extends ConsumerStatefulWidget {
  const LeaderAttendancePage({super.key});

  @override
  ConsumerState<LeaderAttendancePage> createState() => _LeaderAttendancePageState();
}

class _LeaderAttendancePageState extends ConsumerState<LeaderAttendancePage> {
  _View _view = _View.classes;

  /// «Yana ko'rsatish» xatosi (yuklangan qatorlar qoladi).
  String? _moreError;

  AttendanceListStatus? get _status => switch (_view) {
    _View.classes => null,
    _View.late => AttendanceListStatus.late,
    _View.absent => AttendanceListStatus.absent,
  };

  void _select(_View view) => setState(() {
    _view = view;
    _moreError = null;
  });

  Future<void> _refresh() async {
    final status = _status;
    setState(() => _moreError = null);
    ref.invalidate(leaderAttendanceProvider);
    if (status != null) ref.invalidate(attendanceListProvider(status));
    try {
      await ref.read(leaderAttendanceProvider.future);
      if (status != null) await ref.read(attendanceListProvider(status).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _loadMore(AttendanceListStatus status) async {
    setState(() => _moreError = null);
    try {
      await ref.read(attendanceListProvider(status).notifier).loadMore();
    } on ApiFailure catch (failure) {
      if (mounted && status == _status) setState(() => _moreError = failureText(failure));
    }
  }

  /// «Kechikdi · 14» — son va nuqta yozuvdan ajralmaydi (U+00A0).
  String _label(_View view, DayCounts totals) => switch (view) {
    _View.classes => 'Sinflar',
    _View.late => 'Kechikdi$nbsp·$nbsp${totals.late}',
    _View.absent => 'Kelmadi$nbsp·$nbsp${totals.absent}',
  };

  @override
  Widget build(BuildContext context) {
    final attendance = ref.watch(leaderAttendanceProvider);
    final data = attendance.valueOrNull;
    // Dam olish kuni sinflar yo'q — bo'limlar ham ko'rsatilmaydi.
    final schoolDay = data != null && data.classes.isNotEmpty;
    final status = _status;
    return GScreen(
      onRefresh: _refresh,
      // Server faqat bugungi kunni beradi — sana tanlanmaydi. Katta shriftda belgi sarlavhani siqmasin: izoh qatorida.
      top: usesLargeText(context)
          ? const GTopBar(title: 'Davomat', subtitle: 'Bugun')
          : const GTopBar(
              title: 'Davomat',
              actions: [GChip(label: 'Bugun', icon: GIcons.calendarBlank)],
            ),
      children: [
        if (schoolDay)
          LeaderSegments<_View>(
            key: const Key('attendance.tabs'),
            options: _View.values,
            selected: _view,
            onChanged: _select,
            labelOf: (view) => _label(view, data.totals),
            keyOf: (view) => view.name,
          ),
        if (schoolDay && status != null) ..._students(status) else ..._classes(attendance),
      ],
    );
  }

  List<Widget> _classes(AsyncValue<LeaderAttendance> attendance) => leaderStateChildren(
    value: attendance,
    keyPrefix: 'attendance',
    generatedAt: (data) => data.generatedAt,
    onRetry: _refresh,
    content: (data) => data.classes.isEmpty
        ? const [
            GNote(
              key: Key('attendance.dayOff'),
              kind: GNoteKind.plain,
              icon: GIcons.calendarBlank,
              text: "Bugun o'quv kuni emas — sinflarda davomat yo'q.",
            ),
          ]
        : [
            _SchoolSummary(totals: data.totals),
            GSection(
              title: 'Sinflar · ${data.classes.length}',
              trailing: Text('eng pasti tepada', style: GText.caption),
              child: GList(children: [for (final row in data.classes) _ClassRow(row: row)]),
            ),
          ],
  );

  /// «Kechikdi» yoki «Kelmadi»: sinf, keyin ism tartibida; bo'sh — yaxshi xabar.
  List<Widget> _students(AttendanceListStatus status) => leaderListChildren(
    ref.watch(attendanceListProvider(status)),
    keyPrefix: 'attendance.${status.name}',
    errorText: "Ro'yxatni yuklab bo'lmadi. Qayta urinib ko'ring.",
    onRetry: () => ref.invalidate(attendanceListProvider(status)),
    content: (page) => _studentPage(page, status),
  );

  List<Widget> _studentPage(LeaderPage<AttendanceListRow> page, AttendanceListStatus status) => [
    if (page.items.isEmpty)
      GNote(
        key: Key('attendance.${status.name}.empty'),
        kind: GNoteKind.ok,
        icon: GIcons.checkCircle,
        text: switch (status) {
          AttendanceListStatus.late => "Bugun kechikkan o'quvchi yo'q.",
          AttendanceListStatus.absent => "Bugun sababsiz kelmagan o'quvchi yo'q.",
        },
      )
    else
      GList(
        key: Key('attendance.${status.name}.list'),
        children: [for (final row in page.items) _StudentListRow(row: row, status: status)],
      ),
    if (page.hasMore)
      LeaderMoreButton(
        key: Key('attendance.${status.name}.more'),
        loading: page.isLoadingMore,
        error: _moreError,
        onPressed: () => _loadMore(status),
      ),
  ];
}

/// O'quvchi: ism (so'z o'rtasidan uzilmaydi), sinf va kelgan vaqti yoki oilaga xabar (so'z chegarasida keyingi qatorga
/// o'tadi). Bosilsa — o'quvchi kartasi.
class _StudentListRow extends StatelessWidget {
  const _StudentListRow({required this.row, required this.status});

  final AttendanceListRow row;
  final AttendanceListStatus status;

  @override
  Widget build(BuildContext context) => StudentRow(
    key: Key('attendance.${status.name}.row.${row.studentId}'),
    studentId: row.studentId,
    name: nameText(row.name),
    subtitle: attendanceRowSubtitle(row, status),
    subtitleLines: usesLargeText(context) ? 3 : 2,
    semanticHint: "O'quvchi kartasini ochish",
    onTap: () => context.push(AppRoutes.leaderStudent(row.classId, row.studentId)),
  );
}

/// «Maktab · 618 / 648 — 95%», rangli chiziq va belgilar.
class _SchoolSummary extends StatelessWidget {
  const _SchoolSummary({required this.totals});

  final DayCounts totals;

  @override
  Widget build(BuildContext context) {
    final legend = [
      (count: totals.came, label: 'Keldi', color: presentColor),
      (count: totals.late, label: 'Kechikdi', color: lateColor),
      (count: totals.excused, label: 'Sababli', color: excusedColor),
      (count: totals.absent, label: 'Kelmadi', color: absentColor),
      if (totals.pending > 0) (count: totals.pending, label: 'Belgilanmagan', color: pendingColor),
    ];
    return GGlass(
      key: const Key('attendance.summary'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Maktab · ${ofTotal(totals.came, totals.total)}',
                  key: const Key('attendance.summary.came'),
                  style: GText.h3,
                ),
              ),
              const SizedBox(width: 12),
              RateText(rate: attendedRate(totals), size: 22),
            ],
          ),
          const SizedBox(height: 12),
          CountsBar(counts: totals),
          const SizedBox(height: 12),
          CountsLegend(parts: legend, withCounts: false),
        ],
      ),
    );
  }
}

/// Sinf qatori: nom belgisi, kelganlar va izoh, foiz. Kechikkan yo'qlama — sariq yozuv, vaqtsiz va ismsiz.
class _ClassRow extends StatelessWidget {
  const _ClassRow({required this.row});

  final LeaderClassRow row;

  @override
  Widget build(BuildContext context) {
    final counts = row.counts;
    final (String title, String subtitle, Color? titleColor) = row.rollcallLate
        ? ("Yo'qlama kutilmoqda", "${counts.total} o'quvchi", GColors.warning)
        : row.rate == null
        ? ('Hali belgilanmagan', "${counts.total} o'quvchi", null)
        : ('${ofTotal(counts.came, counts.total)} keldi', countsSummary(counts), null);
    final lines = usesLargeText(context) ? 2 : 1;
    return MergeSemantics(
      child: GPressable(
        key: Key('attendance.class.${row.classId}'),
        pressedScale: .985,
        onTap: () => context.go(AppRoutes.leaderClass(row.classId)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: GSpace.minTap),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(
              children: [
                ClassBadge(name: row.className),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: lines,
                        overflow: TextOverflow.ellipsis,
                        style: titleColor == null ? GText.itemTitle : GText.itemTitle.copyWith(color: titleColor),
                      ),
                      const SizedBox(height: 2),
                      Text(subtitle, maxLines: lines + 1, overflow: TextOverflow.ellipsis, style: GText.caption),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                RateText(rate: row.rate),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
