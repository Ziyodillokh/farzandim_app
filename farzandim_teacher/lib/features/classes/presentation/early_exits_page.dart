// Erta ketish so'rovlari (E20, TZ U32) — `/classes/early-exits`: bugungi so'rovlar (server telefonda faqat bugungini va
// faqat rahbarlik sinflarini beradi). «Qaror kutmoqda» yuqorida (eng yaqin ketish vaqti birinchi), hal qilinganlar
// pastda (faqat ko'rish). Qatorni bosish — so'rov varag'i (E20 varag'i). `/classes/early-exits/:exitId` (push
// bosilganda) — ro'yxat va shu so'rov varag'i darhol ochiq. Ish ekrani: tab menyusi ustida, to'liq ekran.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exit_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/early_exit_sheet.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class EarlyExitsPage extends ConsumerStatefulWidget {
  const EarlyExitsPage({super.key, this.openId});

  /// Ro'yxat yuklangach shu so'rov varag'ini ochish (push).
  final String? openId;

  @override
  ConsumerState<EarlyExitsPage> createState() => _EarlyExitsPageState();
}

class _EarlyExitsPageState extends ConsumerState<EarlyExitsPage> {
  String? _toOpen;

  @override
  void initState() {
    super.initState();
    _toOpen = widget.openId;
    ref.listenManual(earlyExitsControllerProvider, (_, next) => _openRequested(next), fireImmediately: true);
  }

  void _openRequested(AsyncValue<GuardedList<EarlyExit>> list) {
    final id = _toOpen;
    if (id == null || !list.hasValue) return;
    _toOpen = null;
    // Ro'yxat qurilish paytida yuklanishi mumkin — varaq keyingi kadrda.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_open(id));
    });
  }

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.classes);

  Future<void> _refresh() async {
    final messenger = ScaffoldMessenger.of(context);
    if (!ref.read(earlyExitsControllerProvider).hasValue) {
      ref.invalidate(earlyExitsControllerProvider);
      try {
        await ref.read(earlyExitsControllerProvider.future);
      } on ApiFailure {
        // Xato ekranning o'zida.
      }
      return;
    }
    final failure = await ref.read(earlyExitsControllerProvider.notifier).refresh();
    if (failure != null) showClassMessage(messenger, failureText(failure));
  }

  Future<void> _open(String id) async {
    final messenger = ScaffoldMessenger.of(context);
    if (ref.read(earlyExitsControllerProvider.notifier).itemById(id) == null) {
      showClassMessage(messenger, earlyExitMissingText);
      return;
    }
    final result = await showEarlyExitSheet(context, id: id);
    if (result case ActionDone(:final value)) showClassMessage(messenger, earlyExitDoneText(value));
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(earlyExitsControllerProvider);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: 'Erta ketish',
          leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
          actions: [
            if (!usesLargeText(context))
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 130),
                child: const GChip(label: 'Bugun', icon: GIcons.calendarBlank),
              ),
          ],
        ),
        children: switch (list) {
          AsyncData(:final value) => _content(value),
          AsyncError(:final error) when !list.isLoading => loadFailedChildren(
            'exits',
            error,
            fallback: "So'rovlarni yuklab bo'lmadi. Qayta urinib ko'ring.",
            onRetry: _refresh,
          ),
          _ => const [ClassLoading()],
        },
      ),
    );
  }

  List<Widget> _content(GuardedList<EarlyExit> list) {
    final now = ref.watch(attendanceClockProvider)();
    final pending = list.pending;
    final decided = list.decided;
    if (pending.isEmpty && decided.isEmpty) {
      return const [GNote(key: Key('exits.empty'), text: "Bugun erta ketish so'rovi yo'q.")];
    }
    Widget row(EarlyExit item) => StudentRow(
      key: Key('exits.item.${item.id}'),
      studentId: item.studentId,
      name: item.studentName,
      subtitle: list.isBusy(item.id) ? 'Yuborilmoqda…' : earlyExitSubtitle(item, now),
      status: earlyExitListChip(item, now),
      onTap: () => _open(item.id),
      semanticHint: "So'rovni ochish",
    );
    return [
      if (pending.isEmpty)
        const GNote(key: Key('exits.noPending'), kind: GNoteKind.plain, text: "Qaror kutayotgan so'rov yo'q.")
      else
        GSection(
          key: const Key('exits.pending'),
          title: titleWithCount('Qaror kutmoqda', pending.length),
          child: GList(children: [for (final item in pending) row(item)]),
        ),
      if (decided.isNotEmpty)
        GSection(
          key: const Key('exits.decided'),
          title: titleWithCount('Hal qilingan', decided.length),
          child: GList(children: [for (final item in decided) row(item)]),
        ),
    ];
  }
}
