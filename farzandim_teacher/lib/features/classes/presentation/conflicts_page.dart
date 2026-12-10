// Davomat ziddiyatlari (E23·c, TZ U31, U39) — `/classes/conflicts`: bugungi hal qilinmagan ziddiyatlar (server telefonda
// faqat bugungi ochiqlarini va faqat sinf rahbarining sinflarini beradi, eng eskisi birinchi — u eng shoshilinch).
// Hal qilingani ro'yxatdan chiqadi (serverda hal qilinganlar ro'yxati yo'q; natija — qisqa xabar). Qatorni bosish —
// ziddiyat varag'i. `/classes/conflicts/:conflictId` (push bosilganda) — ro'yxat va shu ziddiyat varag'i darhol ochiq.
// Ish ekrani: tab menyusi ustida, to'liq ekran.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/conflicts_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflict_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/conflict_sheet.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/parent_notice_chip.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ConflictsPage extends ConsumerStatefulWidget {
  const ConflictsPage({super.key, this.openId});

  /// Ro'yxat yuklangach shu ziddiyat varag'ini ochish (push).
  final String? openId;

  @override
  ConsumerState<ConflictsPage> createState() => _ConflictsPageState();
}

class _ConflictsPageState extends ConsumerState<ConflictsPage> {
  String? _toOpen;

  @override
  void initState() {
    super.initState();
    _toOpen = widget.openId;
    ref.listenManual(conflictsControllerProvider, (_, next) => _openRequested(next), fireImmediately: true);
  }

  void _openRequested(AsyncValue<GuardedList<AttendanceConflict>> list) {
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
    if (!ref.read(conflictsControllerProvider).hasValue) {
      ref.invalidate(conflictsControllerProvider);
      try {
        await ref.read(conflictsControllerProvider.future);
      } on ApiFailure {
        // Xato ekranning o'zida.
      }
      return;
    }
    final failure = await ref.read(conflictsControllerProvider.notifier).refresh();
    if (failure != null) showClassMessage(messenger, failureText(failure));
  }

  Future<void> _open(String id) async {
    final messenger = ScaffoldMessenger.of(context);
    if (ref.read(conflictsControllerProvider.notifier).itemById(id) == null) {
      showClassMessage(messenger, conflictMissingText);
      return;
    }
    final outcome = await showConflictSheet(context, id: id);
    if (outcome != null) showClassMessage(messenger, conflictDoneText(outcome.studentName, outcome.choice));
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(conflictsControllerProvider);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: 'Ziddiyatlar',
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
            'conflicts',
            error,
            fallback: "Ziddiyatlarni yuklab bo'lmadi. Qayta urinib ko'ring.",
            onRetry: _refresh,
          ),
          _ => const [ClassLoading()],
        },
      ),
    );
  }

  List<Widget> _content(GuardedList<AttendanceConflict> list) {
    final items = list.items;
    if (items.isEmpty) {
      return const [GNote(key: Key('conflicts.empty'), text: "Bugun hal qilinmagan ziddiyat yo'q.")];
    }
    return [
      if (items.any((item) => item.kind == ConflictKind.notInClass))
        const GNote(key: Key('conflicts.parentNote'), kind: GNoteKind.plain, text: conflictParentNote),
      GSection(
        key: const Key('conflicts.open'),
        title: titleWithCount('Hal qilinmagan', items.length),
        child: GList(
          children: [
            for (final item in items)
              StudentRow(
                key: Key('conflicts.item.${item.id}'),
                studentId: item.studentId,
                name: item.studentName,
                subtitle: list.isBusy(item.id) ? 'Yuborilmoqda…' : conflictSubtitle(item),
                status: _status(item),
                onTap: () => _open(item.id),
                semanticHint: 'Ziddiyatni ochish',
              ),
          ],
        ),
      ),
    ];
  }

  /// O'ngdagi belgi: «Darsda yo'q» — ota-onaga xabargacha vaqt; qolganlarida — hodisa vaqti.
  static Widget _status(AttendanceConflict item) => item.kind == ConflictKind.notInClass
      ? ParentNoticeChip(conflict: item, compact: true)
      : GChip(label: item.time, icon: item.kind.icon);
}
