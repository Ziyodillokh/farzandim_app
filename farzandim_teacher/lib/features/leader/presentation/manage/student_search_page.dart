// O'quvchi qidiruvi («Boshqaruv» → O'quvchilar, «Maktab» → Qidirish / Karta): ism bo'yicha butun maktabdan
// (`GET /school/leader/students?search=`), natija sinf, keyin ism tartibida. Yozish to'xtagach ~300 ms dan keyin
// so'raladi; 2 belgidan kam — so'rov yo'q, qisqa izoh. Matn o'zgarsa eski so'rov javobi ekranga chiqmaydi (har matn —
// alohida ro'yxat, eskisi kuzatilmaydi). Qator — o'quvchi kartasiga (D15), u yerda kartani bloklash.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart' show studentListProvider;
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/student_list_row.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Yozish to'xtagandan keyin so'rovgacha.
const Duration studentSearchDebounce = Duration(milliseconds: 300);

class StudentSearchPage extends ConsumerStatefulWidget {
  const StudentSearchPage({super.key, this.forCard = false});

  /// «Karta» tez amalidan: kartani bloklash uchun o'quvchini topish izohi bilan.
  final bool forCard;

  @override
  ConsumerState<StudentSearchPage> createState() => _StudentSearchPageState();
}

class _StudentSearchPageState extends ConsumerState<StudentSearchPage> {
  final _field = TextEditingController();
  Timer? _debounce;

  /// Maydondagi matn (tozalangan) va so'ralgani — yozish to'xtagach tenglashadi.
  String _typed = '';
  String _applied = '';
  String? _moreError;

  @override
  void dispose() {
    _debounce?.cancel();
    _field.dispose();
    super.dispose();
  }

  static bool _searchable(String text) => text.length >= minStudentSearch;

  StudentQuery? get _query => _searchable(_applied) ? (classId: null, search: _applied) : null;

  void _onChanged(String raw) {
    _debounce?.cancel();
    final text = normalizeStudentSearch(raw);
    setState(() {
      _typed = text;
      _moreError = null;
      // Qisqa matn — natija darhol yo'qoladi (eski natija yangi matnga tegishli emas).
      if (!_searchable(text)) _applied = '';
    });
    if (_searchable(text)) _debounce = Timer(studentSearchDebounce, () => _apply(text));
  }

  void _apply(String text) {
    _debounce?.cancel();
    if (!mounted || !_searchable(text) || text == _applied) return;
    setState(() {
      _applied = text;
      _moreError = null;
    });
  }

  Future<void> _refresh() async {
    final query = _query;
    if (query == null) return;
    setState(() => _moreError = null);
    ref.invalidate(studentListProvider(query));
    try {
      await ref.read(studentListProvider(query).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _loadMore(StudentQuery query) async {
    setState(() => _moreError = null);
    try {
      await ref.read(studentListProvider(query).notifier).loadMore();
    } on ApiFailure catch (failure) {
      if (mounted && query == _query) setState(() => _moreError = failureText(failure));
    }
  }

  @override
  Widget build(BuildContext context) {
    final query = _query;
    return ManageScaffold(
      // Sarlavha qisqa so'z: katta shriftda ham bir qatorga sig'adi.
      title: widget.forCard ? 'Karta' : 'Qidiruv',
      subtitle: widget.forCard ? "O'quvchini toping" : "O'quvchilar, ism bo'yicha",
      fallback: AppRoutes.leaderManage,
      onRefresh: _refresh,
      children: [
        if (widget.forCard)
          const GNote(
            key: Key('students.cardNote'),
            kind: GNoteKind.plain,
            icon: GIcons.scan,
            text: "Kartasi yo'qolgan yoki singan o'quvchini toping — kartani uning sahifasida bloklaysiz.",
          ),
        GTextField(
          key: const Key('students.search'),
          label: 'Qidiruv',
          hint: 'Ism yoki familiya',
          controller: _field,
          autofocus: true,
          textInputAction: TextInputAction.search,
          textCapitalization: TextCapitalization.words,
          onChanged: _onChanged,
          onSubmitted: (raw) => _apply(normalizeStudentSearch(raw)),
        ),
        if (!_searchable(_typed))
          const GNote(
            key: Key('students.hint'),
            kind: GNoteKind.plain,
            icon: GIcons.magnifyingGlass,
            text: 'Kamida 2 ta harf yozing — butun maktabdan qidiriladi.',
          )
        else if (query != null)
          ...leaderListChildren(
            ref.watch(studentListProvider(query)),
            keyPrefix: 'students',
            errorText: "Qidiruv natijasini yuklab bo'lmadi. Qayta urinib ko'ring.",
            onRetry: _refresh,
            content: (page) => _results(page, query),
          ),
      ],
    );
  }

  List<Widget> _results(LeaderPage<StudentListItem> page, StudentQuery query) => [
    if (page.items.isEmpty)
      const GNote(
        key: Key('students.empty'),
        kind: GNoteKind.plain,
        text: 'Hech kim topilmadi — ism yoki familiyani tekshiring.',
      )
    else
      GList(
        children: [
          for (final item in page.items)
            StudentListRow(
              key: Key('students.row.${item.id}'),
              item: item,
              subtitle: foundStudentClassText(item),
              onTap: () => context.push(AppRoutes.leaderFoundStudent(item.id)),
            ),
        ],
      ),
    if (page.hasMore)
      LeaderMoreButton(
        key: const Key('students.more'),
        loading: page.isLoadingMore,
        error: _moreError,
        onPressed: () => _loadMore(query),
      ),
  ];
}
