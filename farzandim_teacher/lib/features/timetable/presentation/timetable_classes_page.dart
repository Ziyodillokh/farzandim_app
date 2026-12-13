// Rahbar «Dars jadvali» — sinf tanlovi (`timetable.manage`): qidiruv va sinflar parallel bo'yicha («5-sinflar»), har
// sinf — katta tugma. Bosilganda — sinfning haftalik jadvali.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Qidiruv: katta-kichik harf, chiziqcha va bo'shliqsiz («5a» = «5-A»).
String _searchKey(String text) => text.toLowerCase().replaceAll(RegExp(r'[\s\-‐–]'), '');

/// Parallellar tartibida: `(sinf, nomi)`; noma'lum sinf — oxirida.
List<({int grade, List<SchoolClassItem> classes})> groupByGrade(List<SchoolClassItem> classes) {
  final groups = <int, List<SchoolClassItem>>{};
  for (final item in classes) {
    groups.putIfAbsent(item.grade, () => []).add(item);
  }
  final grades = groups.keys.toList()..sort((a, b) => a == 0 ? 1 : (b == 0 ? -1 : a.compareTo(b)));
  return [
    for (final grade in grades)
      (grade: grade, classes: List.unmodifiable(groups[grade]!..sort((a, b) => a.name.compareTo(b.name)))),
  ];
}

String gradeTitle(int grade) => grade == 0 ? 'Boshqa sinflar' : '$grade-sinflar';

class TimetableClassesPage extends ConsumerStatefulWidget {
  const TimetableClassesPage({super.key});

  @override
  ConsumerState<TimetableClassesPage> createState() => _TimetableClassesPageState();
}

class _TimetableClassesPageState extends ConsumerState<TimetableClassesPage> {
  final _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    ref.invalidate(timetableClassesProvider);
    try {
      await ref.read(timetableClassesProvider.future);
    } on ApiFailure {
      return;
    }
  }

  @override
  Widget build(BuildContext context) => ManageScaffold(
    key: const Key('timetableClasses'),
    title: 'Dars jadvali',
    subtitle: 'Sinfni tanlang',
    fallback: AppRoutes.leaderManage,
    onRefresh: _refresh,
    children: leaderStateChildren(
      value: ref.watch(timetableClassesProvider),
      keyPrefix: 'timetableClasses',
      onRetry: _refresh,
      content: _content,
    ),
  );

  List<Widget> _content(List<SchoolClassItem> classes) {
    final query = _searchKey(_query.text);
    final found = query.isEmpty ? classes : classes.where((item) => _searchKey(item.name).contains(query)).toList();
    final showShift = classes.map((item) => item.shiftName).toSet().length > 1;
    return [
      GTextField(
        key: const Key('timetableClasses.search'),
        label: 'Sinf qidirish',
        hint: 'Masalan: 5-A',
        controller: _query,
        textInputAction: TextInputAction.search,
        onChanged: (_) => setState(() {}),
      ),
      if (classes.isEmpty)
        const GNote(
          key: Key('timetableClasses.none'),
          kind: GNoteKind.plain,
          text: "Maktabda hali sinf yo'q — sinflar Maktab panelida qo'shiladi.",
        )
      else if (found.isEmpty)
        const GNote(key: Key('timetableClasses.empty'), kind: GNoteKind.plain, text: 'Bunday sinf topilmadi.')
      else
        for (final group in groupByGrade(found))
          GSection(
            key: Key('timetableClasses.grade.${group.grade}'),
            title: gradeTitle(group.grade),
            child: _ClassGrid(classes: group.classes, showShift: showShift),
          ),
    ];
  }
}

class _ClassGrid extends StatelessWidget {
  const _ClassGrid({required this.classes, required this.showShift});

  final List<SchoolClassItem> classes;
  final bool showShift;

  static const _gap = 10.0;

  @override
  Widget build(BuildContext context) {
    final columns = usesLargeText(context) ? 2 : 3;
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (constraints.maxWidth - _gap * (columns - 1)) / columns;
        return Wrap(
          spacing: _gap,
          runSpacing: _gap,
          children: [
            for (final item in classes)
              SizedBox(
                width: width,
                child: _ClassTile(item: item, showShift: showShift),
              ),
          ],
        );
      },
    );
  }
}

class _ClassTile extends StatelessWidget {
  const _ClassTile({required this.item, required this.showShift});

  final SchoolClassItem item;
  final bool showShift;

  @override
  Widget build(BuildContext context) => GPressable(
    key: Key('timetableClasses.class.${item.id}'),
    semanticLabel: '${item.name} sinf jadvali',
    onTap: () => context.push(AppRoutes.leaderTimetableClass(item.id, name: item.name)),
    child: GGlass(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14),
      child: Column(
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(item.name, maxLines: 1, style: GText.display(18)),
          ),
          if (showShift && item.shiftName.isNotEmpty) ...[
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(item.shiftName, maxLines: 1, style: GText.caption),
            ),
          ],
        ],
      ),
    ),
  );
}
