// Topshiriq bo'yicha o'quvchilar ishlari (TZ U22, U24): kim topshirdi, nechtasi tekshirilmagan; «Tekshirishni
// boshlash» — birinchi tekshirilmagan ish. Topshirgan o'quvchi qatori bosilsa — o'sha ish ochiladi. Topshiriqni
// o'chirish — tasdiq bilan (server yumshoq o'chiradi; tiklash ekrani yo'q, shuning uchun tiklashni va'da qilmaymiz).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/application/homework_actions.dart';
import 'package:farzandim_teacher/features/homework/application/submission_sheet_controller.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SubmissionsPage extends ConsumerStatefulWidget {
  const SubmissionsPage({required this.assignmentId, super.key});

  final String assignmentId;

  @override
  ConsumerState<SubmissionsPage> createState() => _SubmissionsPageState();
}

class _SubmissionsPageState extends ConsumerState<SubmissionsPage> {
  /// O'chirish so'rovi ketayotganda tugma o'chiq — ikkinchi tasdiq va ikkinchi DELETE bo'lmasin.
  bool _deleting = false;

  String get assignmentId => widget.assignmentId;

  Future<void> _refresh() async {
    final messenger = ScaffoldMessenger.of(context);
    ref.invalidate(submissionSheetProvider(assignmentId));
    try {
      await ref.read(submissionSheetProvider(assignmentId).future);
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  Future<void> _delete() async {
    final confirmed = await showGSheet<bool>(context, builder: (_) => const _DeleteSheet());
    if (confirmed != true || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _deleting = true);
    try {
      await ref.read(homeworkActionsProvider).delete(assignmentId);
      messenger.showSnackBar(const SnackBar(content: Text("Uy ishi o'chirildi")));
      if (mounted) _close();
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(homeworkFailureText(error))));
    } finally {
      if (mounted) setState(() => _deleting = false);
    }
  }

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.homework);

  @override
  Widget build(BuildContext context) {
    final sheet = ref.watch(submissionSheetProvider(assignmentId));
    final value = sheet.valueOrNull;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: value?.title ?? 'Uy ishi',
          leading: GIconButton(
            key: const Key('submissions.back'),
            icon: GIcons.arrowLeft,
            label: 'Orqaga',
            onPressed: _close,
          ),
          actions: [
            if (value != null && value.canReview)
              GIconButton(
                key: const Key('submissions.delete'),
                icon: GIcons.trash,
                label: "Uy ishini o'chirish",
                onPressed: _deleting ? null : _delete,
              ),
          ],
        ),
        children: switch (sheet) {
          AsyncValue(valueOrNull: final value?) => _content(value),
          AsyncError(:final error) when !sheet.isLoading => [
            GNote(
              key: const Key('submissions.error'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Ishlarni yuklab bo'lmadi.",
            ),
            GButton(label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: _refresh),
          ],
          _ => const [
            Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
        },
      ),
    );
  }

  List<Widget> _content(SubmissionSheet sheet) {
    final counts = sheet.counts;
    final first = sheet.nextToReview();
    final showClass = sheet.students.map((s) => s.className).toSet().length > 1;
    return [
      _Summary(sheet: sheet),
      if (sheet.canReview && first != null)
        GButton(
          key: const Key('submissions.start'),
          label: 'Tekshirishni boshlash · ${counts.submitted}',
          icon: GIcons.camera,
          onPressed: () => context.push(AppRoutes.review(assignmentId, studentId: first.studentId)),
        ),
      if (!sheet.canReview)
        const GNote(key: Key('submissions.readOnly'), text: 'Ishlarni faqat topshiriq muallifi tekshiradi.'),
      if (sheet.students.isEmpty)
        const GNote(key: Key('submissions.empty'), text: "Bu sinflarda hozircha o'quvchi yo'q.")
      else
        GSection(
          title: "O'quvchilar",
          child: GList(
            children: [
              for (final student in sheet.students)
                _StudentRow(
                  student: student,
                  showClass: showClass,
                  onTap: student.submission == null
                      ? null
                      : () => context.push(AppRoutes.review(assignmentId, studentId: student.studentId)),
                ),
            ],
          ),
        ),
    ];
  }
}

class _Summary extends StatelessWidget {
  const _Summary({required this.sheet});

  final SubmissionSheet sheet;

  @override
  Widget build(BuildContext context) {
    final counts = sheet.counts;
    final handedIn = counts.total - counts.missing;
    final due = sheet.dueDate;
    final note = sheet.note;
    final today = DateTime.now();
    return GGlass(
      key: const Key('submissions.summary'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (due != null) ...[
            GChip(label: dueText(due, today), kind: dueChipKind(due, today), icon: GIcons.calendarCheck),
            const SizedBox(height: 10),
          ],
          if (note != null && note.isNotEmpty) ...[
            Text(note, style: GText.body),
            const SizedBox(height: 12),
          ],
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: '$handedIn', style: GText.itemTitle),
                TextSpan(text: ' / ${counts.total} topshirdi', style: GText.caption),
              ],
            ),
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(3),
            child: LinearProgressIndicator(
              value: counts.total == 0 ? 0 : handedIn / counts.total,
              minHeight: 6,
              backgroundColor: const Color(0x14FFFFFF),
              color: GColors.link,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (counts.submitted > 0)
                GChip(label: '${counts.submitted} tekshirishga', kind: GChipKind.info, icon: GIcons.camera),
              if (counts.accepted > 0)
                GChip(label: '${counts.accepted} qabul', kind: GChipKind.ok, icon: GIcons.checkCircle),
              if (counts.returned > 0)
                GChip(
                  label: '${counts.returned} qaytarildi',
                  kind: GChipKind.warn,
                  icon: GIcons.arrowCounterClockwise,
                ),
              if (counts.missing > 0) GChip(label: '${counts.missing} topshirmagan'),
            ],
          ),
        ],
      ),
    );
  }
}

class _StudentRow extends StatelessWidget {
  const _StudentRow({required this.student, required this.showClass, this.onTap});

  final StudentWork student;
  final bool showClass;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final submission = student.submission;
    final status = submission?.status;
    final subtitle = [
      if (showClass && student.className.isNotEmpty) student.className,
      if (submission != null) '${shortDate(submission.submittedAt.toLocal())}, ${clockText(submission.submittedAt)}',
    ].join(' · ');
    return GListItem(
      key: Key('submissions.student.${student.studentId}'),
      title: student.name,
      subtitle: subtitle.isEmpty ? null : subtitle,
      leading: GAvatar(initials: initialsOf(student.name), hue: avatarHue(student.name), size: 40),
      trailing: GChip(label: submissionStatusLabel(status), kind: submissionChipKind(status)),
      onTap: onTap,
      showChevron: false,
    );
  }
}

class _DeleteSheet extends StatelessWidget {
  const _DeleteSheet();

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text("Uy ishini o'chirasizmi?", style: GText.h2),
      const SizedBox(height: 8),
      Text(
        "Topshiriq va yuborilgan ishlar o'quvchilar, ota-onalar va sizning ro'yxatingizdan yo'qoladi.",
        style: GText.caption,
      ),
      const SizedBox(height: 20),
      GButton(
        key: const Key('submissions.delete.confirm'),
        label: "O'chirish",
        kind: GButtonKind.sos,
        icon: GIcons.trash,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 8),
      GButton(label: 'Bekor qilish', kind: GButtonKind.ghost, onPressed: () => Navigator.of(context).pop(false)),
    ],
  );
}
