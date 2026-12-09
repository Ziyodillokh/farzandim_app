// «Sababli» arizalar (E24, TZ U35) — `/classes/absence-notices`: ota-onalar yuborgan arizalar (sinf rahbari o'z
// sinfinikini ko'radi; telefonda — kutilayotganlar va so'nggi 14 kunda tugaganlar). Kutilayotganlar yuqorida, ko'rib
// chiqilganlar pastda. Qatorni bosish — ariza sahifasi (`/classes/absence-notices/:noticeId`). Ish ekrani: tab menyusi
// ustida, to'liq ekran.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notice_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class AbsenceNoticesPage extends ConsumerWidget {
  const AbsenceNoticesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(absenceNoticesControllerProvider);
    Future<void> refresh() => refreshAbsenceNotices(context, ref);

    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: refresh,
        top: GTopBar(
          title: 'Sababli arizalar',
          leading: GTopBar.back(
            label: 'Orqaga',
            onPressed: () => context.canPop() ? context.pop() : context.go(AppRoutes.classes),
          ),
        ),
        children: switch (list) {
          AsyncData(:final value) => _content(context, ref, value),
          AsyncError(:final error) when !list.isLoading => loadFailedChildren(
            'notices',
            error,
            fallback: "Arizalarni yuklab bo'lmadi. Qayta urinib ko'ring.",
            onRetry: refresh,
          ),
          _ => const [ClassLoading()],
        },
      ),
    );
  }

  static List<Widget> _content(BuildContext context, WidgetRef ref, GuardedList<AbsenceNotice> list) {
    final today = tashkentDayKey(ref.watch(attendanceClockProvider)());
    final pending = list.pending;
    final decided = list.decided;
    if (pending.isEmpty && decided.isEmpty) {
      return const [GNote(key: Key('notices.empty'), text: "Hozircha «Sababli» ariza yo'q.")];
    }
    Widget row(AbsenceNotice notice) => StudentRow(
      key: Key('notices.item.${notice.id}'),
      studentId: notice.studentId,
      name: notice.studentName,
      subtitle: noticeSubtitle(notice, today),
      status: noticeStatusChip(notice),
      onTap: () => context.go(AppRoutes.absenceNotice(notice.id)),
      semanticHint: 'Arizani ochish',
    );
    return [
      if (pending.isEmpty)
        const GNote(key: Key('notices.noPending'), kind: GNoteKind.plain, text: "Ko'rib chiqilmagan ariza yo'q.")
      else
        GSection(
          key: const Key('notices.pending'),
          title: titleWithCount('Kutilmoqda', pending.length),
          child: GList(children: [for (final notice in pending) row(notice)]),
        ),
      if (decided.isNotEmpty)
        GSection(
          key: const Key('notices.decided'),
          title: titleWithCount("Ko'rib chiqilgan", decided.length),
          child: GList(children: [for (final notice in decided) row(notice)]),
        ),
      const GNote(
        kind: GNoteKind.plain,
        text: "Telefonda — so'nggi 14 kundagi arizalar. Eskilari Maktab panelida.",
      ),
    ];
  }
}

/// Pastga tortish va «Qayta urinish» (ro'yxat va ariza sahifasi): ro'yxat bor bo'lsa — xato xabar bilan (eski ro'yxat
/// qoladi), yo'q bo'lsa — ekranda.
Future<void> refreshAbsenceNotices(BuildContext context, WidgetRef ref) async {
  final messenger = ScaffoldMessenger.of(context);
  if (!ref.read(absenceNoticesControllerProvider).hasValue) {
    ref.invalidate(absenceNoticesControllerProvider);
    try {
      await ref.read(absenceNoticesControllerProvider.future);
    } on ApiFailure {
      // Xato ekranning o'zida.
    }
    return;
  }
  final failure = await ref.read(absenceNoticesControllerProvider.notifier).refresh();
  if (failure != null) showClassMessage(messenger, failureText(failure));
}
