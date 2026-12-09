// «Uy ishi» tabi (TZ U20–U24, dizayn E12): tekshirishni kutayotgan ishlar va mening topshiriqlarim. «+» — yangi
// yozma uy ishi (faqat berish mumkin bo'lgan sinf bo'lsa: 1–4-sinf maktab sozlamasiga bog'liq).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/application/my_assignments_controller.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class HomeworkPage extends ConsumerWidget {
  const HomeworkPage({super.key});

  static Future<void> _refresh(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    ref
      ..invalidate(myAssignmentsFamily)
      ..invalidate(teachingLoadProvider);
    try {
      await ref.read(myAssignmentsProvider(pendingReview: false).future);
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  static Future<void> _loadMore(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(myAssignmentsProvider(pendingReview: false).notifier).loadMore();
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mine = ref.watch(myAssignmentsProvider(pendingReview: false));
    final pending = ref.watch(myAssignmentsProvider(pendingReview: true)).valueOrNull?.items ?? const [];
    final load = ref.watch(teachingLoadProvider).valueOrNull;
    // Yuklama hali kelmagan yoki xato bo'lsa ham «+» — forma xatoni o'zi ko'rsatadi.
    final canCreate = load == null || load.assignable.isNotEmpty;
    final toReview = pending.fold<int>(0, (sum, a) => sum + a.counts.submitted);
    return GScreen(
      onRefresh: () => _refresh(context, ref),
      top: GTopBar(
        title: 'Uy ishi',
        actions: [
          if (canCreate)
            GIconButton(
              key: const Key('homework.new'),
              icon: GIcons.plus,
              label: 'Yangi uy ishi',
              onPressed: () => context.push(AppRoutes.newHomework),
            ),
        ],
      ),
      children: [
        if (toReview > 0) _ReviewCard(count: toReview, onStart: () => context.push(AppRoutes.review(pending.first.id))),
        if (load != null && load.assignable.isEmpty && load.items.isNotEmpty)
          const GNote(
            key: Key('homework.primaryOff'),
            text:
                "Maktabingizda 1–4-sinflarga yozma uy ishi berish o'chirilgan. Yuqori sinflaringiz bo'lsa — shu "
                'yerdan berasiz.',
          ),
        ..._list(context, ref, mine),
      ],
    );
  }

  List<Widget> _list(BuildContext context, WidgetRef ref, AsyncValue<AssignmentListState> mine) => switch (mine) {
    AsyncValue(valueOrNull: final value?) when value.items.isEmpty => const [
      GNote(
        key: Key('homework.empty'),
        text:
            "Hali topshiriq yo'q. «+» bilan sinfga yozma uy ishi bering — o'quvchilar daftar suratini Parvoz Growth "
            'orqali yuboradi.',
      ),
    ],
    AsyncValue(valueOrNull: final value?) => [
      GSection(
        title: 'Mening topshiriqlarim',
        child: Column(
          children: [
            for (final (index, assignment) in value.items.indexed) ...[
              if (index > 0) const SizedBox(height: 12),
              _AssignmentCard(
                assignment: assignment,
                onTap: assignment.isWritten ? () => context.push(AppRoutes.submissions(assignment.id)) : null,
              ),
            ],
          ],
        ),
      ),
      if (value.hasMore)
        GButton(
          key: const Key('homework.more'),
          label: "Yana ko'rsatish",
          kind: GButtonKind.ghost,
          loading: value.isLoadingMore,
          onPressed: value.isLoadingMore ? null : () => _loadMore(context, ref),
        ),
    ],
    AsyncError(:final error) when !mine.isLoading => [
      GNote(
        key: const Key('homework.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureText(error) : "Topshiriqlarni yuklab bo'lmadi.",
      ),
      GButton(label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: () => _refresh(context, ref)),
    ],
    _ => const [
      Padding(
        padding: EdgeInsets.all(32),
        child: Center(child: CircularProgressIndicator()),
      ),
    ],
  };
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.count, required this.onStart});

  final int count;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) => GGlass(
    key: const Key('homework.toReview'),
    kind: GGlassKind.feat,
    child: Row(
      children: [
        const GTile(icon: GIcons.camera, hue: GHue.teal, size: 52),
        const SizedBox(width: 14),
        Expanded(
          child: MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('TEKSHIRISHGA', style: GText.label.copyWith(color: GColors.link)),
                const SizedBox(height: 4),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Text('$count', style: GText.display(28)),
                    const SizedBox(width: 6),
                    Flexible(child: Text('ta yangi ish', style: GText.caption)),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 10),
        GButton(
          key: const Key('homework.startReview'),
          label: 'Boshlash',
          size: GButtonSize.md,
          expand: false,
          onPressed: onStart,
        ),
      ],
    ),
  );
}

class _AssignmentCard extends StatelessWidget {
  const _AssignmentCard({required this.assignment, this.onTap});

  final MyAssignment assignment;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final due = assignment.dueDate;
    final today = DateTime.now();
    final counts = assignment.counts;
    final card = GGlass(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  assignmentLine(assignment),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: GText.caption,
                ),
              ),
              if (due != null) ...[
                const SizedBox(width: 8),
                GChip(label: dueText(due, today), kind: dueChipKind(due, today), icon: GIcons.calendarCheck),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Text(
            assignment.title ?? 'Material',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: GText.itemTitle,
          ),
          if (assignment.isWritten) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Qabul: ${counts.accepted} · Qaytarildi: ${counts.returned}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GText.caption,
                  ),
                ),
                const SizedBox(width: 8),
                if (counts.submitted > 0)
                  GChip(label: '${counts.submitted} tekshirishga', kind: GChipKind.info, icon: GIcons.camera)
                else if (counts.handedIn > 0)
                  const GChip(label: 'Tekshirildi', kind: GChipKind.ok, icon: GIcons.checkCircle),
              ],
            ),
          ],
        ],
      ),
    );
    final onTap = this.onTap;
    if (onTap == null) return MergeSemantics(key: Key('homework.assignment.${assignment.id}'), child: card);
    return MergeSemantics(
      child: GPressable(
        key: Key('homework.assignment.${assignment.id}'),
        onTap: onTap,
        pressedScale: .985,
        child: card,
      ),
    );
  }
}
