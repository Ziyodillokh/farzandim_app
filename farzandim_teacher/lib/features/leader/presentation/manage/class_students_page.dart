// Sinf o'quvchilari (D05 → «O'quvchilar»): butun ro'yxat ism tartibida (`GET /school/leader/students?classId=`),
// sahifalab — «Yana ko'rsatish». Faol kartasi yo'q o'quvchida «karta yo'q» belgisi; qator — o'quvchi kartasiga (D15).
// Kelgan o'quvchining kartasi ham shu yerdan topiladi (sinf sahifasida faqat bugun yo'qlar). Sinf yo'q (404) yoki
// vakolatdan tashqari (403) — tushunarli izoh.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart' show studentListProvider;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart' show leaderAttendanceProvider;
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel;
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/student_list_row.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderClassStudentsPage extends ConsumerStatefulWidget {
  const LeaderClassStudentsPage({required this.classId, super.key});

  final String classId;

  @override
  ConsumerState<LeaderClassStudentsPage> createState() => _LeaderClassStudentsPageState();
}

class _LeaderClassStudentsPageState extends ConsumerState<LeaderClassStudentsPage> {
  String? _moreError;

  StudentQuery get _query => (classId: widget.classId, search: null);

  Future<void> _refresh() async {
    setState(() => _moreError = null);
    ref.invalidate(studentListProvider(_query));
    try {
      await ref.read(studentListProvider(_query).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _loadMore() async {
    setState(() => _moreError = null);
    try {
      await ref.read(studentListProvider(_query).notifier).loadMore();
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _moreError = failureText(failure));
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(studentListProvider(_query));
    // Sarlavha javobdan oldin ham: davomatdagi sinf nomi.
    final listedName = ref.watch(leaderAttendanceProvider).valueOrNull?.classNames[widget.classId];
    final name = list.valueOrNull?.items.firstOrNull?.className ?? listedName;
    return ManageScaffold(
      title: name == null ? "O'quvchilar" : classLabel(name),
      subtitle: name == null ? null : "O'quvchilar",
      fallback: AppRoutes.leaderClass(widget.classId),
      onRefresh: _refresh,
      children: leaderListChildren(
        list,
        keyPrefix: 'roster',
        errorText: "Ro'yxatni yuklab bo'lmadi. Qayta urinib ko'ring.",
        failureTextOf: rosterFailureText,
        onRetry: _refresh,
        content: _content,
      ),
    );
  }

  List<Widget> _content(LeaderPage<StudentListItem> page) => [
    if (page.items.isEmpty)
      const GNote(key: Key('roster.empty'), kind: GNoteKind.plain, text: "Bu sinfda o'quvchi yo'q.")
    else
      GList(
        children: [
          for (final item in page.items)
            StudentListRow(
              key: Key('roster.student.${item.id}'),
              item: item,
              subtitle: rosterCardText(item),
              onTap: () => context.push(AppRoutes.leaderStudent(widget.classId, item.id)),
            ),
        ],
      ),
    if (page.hasMore)
      LeaderMoreButton(
        key: const Key('roster.more'),
        loading: page.isLoadingMore,
        error: _moreError,
        onPressed: _loadMore,
      ),
  ];
}
