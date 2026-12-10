// Rahbar «Xabarlar»i (TZ U55, U56, dizayn D06): uch bo'lim —
// - «Rahbariyatga»: ustozlar bildirgan suhbatlar (faqat direktor; admin — izoh) va rahbarga to'g'ridan-to'g'ri yozilgan
//   ota-ona suhbatlari (ustozniki bilan bir xil `/parent-threads` — faqat o'z suhbatlari); «Ochiq» / «Hal qilingan»;
//   yorliqdagi son — tab nishoni bilan bir xil (ochiq bildirilganlar + o'qilmagan to'g'ridan-to'g'ri suhbatlar);
// - «Ota-onalar» va «Xodimlar»: yuborilgan va tanaffusni kutayotgan e'lonlar (server ikkalasini bitta ro'yxatda beradi).
// Tepada — «Yangi e'lon» (D08) va «Rahbariyatga» bo'limida lupa: o'quvchi, sinf, ustoz yoki ota-ona ismi bo'yicha (ikkala
// ro'yxatda); yozish to'xtagach ~300 ms dan keyin, kamida 2 harf — kamida bo'lsa ro'yxatlar qidiruvsiz, qisqa izoh. Matn
// o'zgarsa eski so'rov javobi ekranga chiqmaydi (har so'rov — alohida ro'yxat).

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/leader_inbox_badge.dart';
import 'package:farzandim_teacher/features/leader/application/leader_messages_providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart'
    show minStudentSearch, normalizeStudentSearch;
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_search_page.dart'
    show studentSearchDebounce;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_segments.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:farzandim_teacher/features/leader/presentation/widgets/message_rows.dart';
import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum LeaderInbox { leadership, parents, staff }

class LeaderMessagesPage extends ConsumerStatefulWidget {
  const LeaderMessagesPage({super.key});

  @override
  ConsumerState<LeaderMessagesPage> createState() => _LeaderMessagesPageState();
}

class _LeaderMessagesPageState extends ConsumerState<LeaderMessagesPage> {
  final _searchField = TextEditingController();
  LeaderInbox _tab = LeaderInbox.leadership;
  ThreadFilter _filter = ThreadFilter.open;
  bool _searching = false;
  Timer? _debounce;

  /// Maydondagi matn (tozalangan) va so'ralgani — yozish to'xtagach tenglashadi.
  String _typed = '';
  String _applied = '';

  /// Ikkala ro'yxat uchun bitta so'rov: holat va qidiruv.
  ThreadQuery get _query => ThreadQuery(_filter, search: _applied);

  static bool _searchable(String text) => text.length >= minStudentSearch;

  @override
  void dispose() {
    _debounce?.cancel();
    _searchField.dispose();
    super.dispose();
  }

  void _toggleSearch() {
    _debounce?.cancel();
    setState(() {
      _searching = !_searching;
      if (!_searching) {
        _searchField.clear();
        _typed = '';
        _applied = '';
      }
    });
  }

  void _onSearchChanged(String raw) {
    _debounce?.cancel();
    final text = normalizeStudentSearch(raw);
    setState(() {
      _typed = text;
      // Qisqa matn — ro'yxatlar darhol qidiruvsiz (eski natija yangi matnga tegishli emas).
      if (!_searchable(text)) _applied = '';
    });
    if (_searchable(text)) _debounce = Timer(studentSearchDebounce, () => _applySearch(text));
  }

  void _applySearch(String text) {
    _debounce?.cancel();
    if (!mounted || !_searchable(text) || text == _applied) return;
    setState(() => _applied = text);
  }

  Future<void> _refresh() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      if (_tab == LeaderInbox.leadership) {
        refreshLeaderInboxBadge(ref);
        final query = _query;
        ref
          ..invalidate(escalationListProvider(query))
          ..invalidate(threadListProvider(query));
        await ref.read(threadListProvider(query).future);
        if (isDirectorRole(ref.read(staffMeProvider).valueOrNull?.role)) {
          await ref.read(escalationListProvider(query).future);
        }
      } else {
        _autoLoaded.clear();
        ref.invalidate(announcementListProvider);
        await ref.read(announcementListProvider.future);
      }
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  /// Keyingi sahifa; xato — xabar (yuklangan qatorlar qoladi).
  Future<void> _loadMore(Future<void> Function() load) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await load();
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  String _label(LeaderInbox tab, int attention) => switch (tab) {
    LeaderInbox.leadership => attention > 0 ? 'Rahbariyatga\u00A0·\u00A0$attention' : 'Rahbariyatga',
    LeaderInbox.parents => 'Ota-onalar',
    LeaderInbox.staff => 'Xodimlar',
  };

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(staffMeProvider).valueOrNull?.role;
    final attention = ref.watch(leaderInboxBadgeProvider).total;
    return GScreen(
      onRefresh: _refresh,
      top: GTopBar(
        title: 'Xabarlar',
        actions: [
          if (_tab == LeaderInbox.leadership)
            GIconButton(
              key: const Key('messages.search'),
              icon: _searching ? GIcons.x : GIcons.magnifyingGlass,
              label: _searching ? 'Qidiruvni yopish' : 'Qidirish',
              onPressed: _toggleSearch,
            ),
          GIconButton(
            key: const Key('messages.announce'),
            icon: GIcons.megaphoneSimple,
            label: "Yangi e'lon",
            onPressed: () => context.push(AppRoutes.leaderAnnounce),
          ),
        ],
      ),
      children: [
        LeaderSegments<LeaderInbox>(
          key: const Key('messages.tabs'),
          options: LeaderInbox.values,
          selected: _tab,
          onChanged: (tab) => setState(() => _tab = tab),
          labelOf: (tab) => _label(tab, attention),
          keyOf: (tab) => tab.name,
        ),
        ...switch (_tab) {
          LeaderInbox.leadership => _leadership(role),
          LeaderInbox.parents => _announcements(guardians: true),
          LeaderInbox.staff => _announcements(guardians: false),
        },
      ],
    );
  }

  List<Widget> _leadership(String? role) {
    final resolved = _filter == ThreadFilter.resolved;
    final query = _query;
    return [
      if (_searching) ...[
        GTextField(
          key: const Key('messages.searchField'),
          label: 'Qidirish',
          hint: "O'quvchi, sinf, ustoz yoki ota-ona",
          controller: _searchField,
          autofocus: true,
          textInputAction: TextInputAction.search,
          textCapitalization: TextCapitalization.words,
          onChanged: _onSearchChanged,
          onSubmitted: (raw) => _applySearch(normalizeStudentSearch(raw)),
        ),
        if (!_searchable(_typed))
          const GNote(
            key: Key('messages.searchHint'),
            kind: GNoteKind.plain,
            icon: GIcons.magnifyingGlass,
            text: "Kamida 2 ta harf yozing — o'quvchi, sinf, ustoz yoki ota-ona ismi.",
          ),
      ],
      if (role == null)
        const LeaderLoading()
      else if (isDirectorRole(role))
        ..._escalations(ref.watch(escalationListProvider(query)), query: query)
      else
        const GNote(key: Key('messages.directorOnly'), icon: GIcons.lockSimple, text: escalationsDirectorOnly),
      ..._direct(ref.watch(threadListProvider(query)), query: query),
      GButton(
        key: Key(resolved ? 'messages.showOpen' : 'messages.showResolved'),
        label: resolved ? 'Ochiqlarga qaytish' : "Hal qilinganlarni ko'rsatish",
        kind: GButtonKind.ghost,
        onPressed: () => setState(() => _filter = resolved ? ThreadFilter.open : ThreadFilter.resolved),
      ),
    ];
  }

  /// Ustozlar bildirgan suhbatlar (D06 yuqori qismi). Qidiruvda son ko'rsatilmaydi (u qidiruvsiz ochiqlar soni).
  List<Widget> _escalations(AsyncValue<LeaderPage<Escalation>> list, {required ThreadQuery query}) {
    final resolved = query.filter == ThreadFilter.resolved;
    final searching = query.term != null;
    final title = resolved ? 'Ustozlar yubordi — hal qilingan' : 'Ustozlar yubordi';
    final data = list.valueOrNull;
    if (data != null) {
      final now = DateTime.now();
      return [
        GSection(
          key: const Key('messages.escalations'),
          title: !resolved && !searching && data.items.isNotEmpty ? '$title\u00A0·\u00A0${data.openCount}' : title,
          child: data.items.isEmpty
              ? GNote(
                  key: const Key('messages.escalations.empty'),
                  text: searching
                      ? "Qidiruv bo'yicha bildirilgan suhbat topilmadi."
                      : resolved
                      ? "Hal qilingan bildirilgan suhbat yo'q."
                      : "Ochiq suhbat yo'q. Ustoz suhbatni «Rahbariyatga bildirish» bilan yuborganda shu yerda "
                            "ko'rinadi.",
                )
              : GList(
                  children: [
                    for (final item in data.items)
                      LeaderThreadRow(
                        key: Key('messages.escalation.${item.id}'),
                        thread: item.thread,
                        staffPrefix: 'Javob: ',
                        via: escalatedByLine(item.teacherName, item.escalatedAt, now),
                        onTap: () => context.push(AppRoutes.leaderEscalation(item.id)),
                      ),
                  ],
                ),
        ),
        if (data.hasMore)
          GButton(
            key: const Key('messages.escalations.more'),
            label: "Yana ko'rsatish",
            kind: GButtonKind.ghost,
            loading: data.isLoadingMore,
            onPressed: data.isLoadingMore
                ? null
                : () => _loadMore(ref.read(escalationListProvider(query).notifier).loadMore),
          ),
      ];
    }
    final error = list.hasError && !list.isLoading ? list.error : null;
    if (error is RequestFailure && error.statusCode == 403) {
      return const [GNote(key: Key('messages.directorOnly'), icon: GIcons.lockSimple, text: escalationsDirectorOnly)];
    }
    if (error != null) {
      return [
        GNote(
          key: const Key('messages.escalations.error'),
          kind: GNoteKind.warn,
          text: error is ApiFailure ? failureText(error) : "Bildirilgan suhbatlarni yuklab bo'lmadi.",
        ),
        GButton(
          label: 'Qayta urinish',
          kind: GButtonKind.ghost,
          onPressed: () => ref
            ..invalidate(escalationListProvider(query))
            ..invalidate(leaderEscalationsOpenProvider),
        ),
      ];
    }
    return const [LeaderLoading()];
  }

  /// Rahbarga to'g'ridan-to'g'ri yozilgan suhbatlar (D06 «To'g'ridan-to'g'ri»): ustozning suhbat ekrani ochiladi.
  List<Widget> _direct(AsyncValue<ThreadListState> list, {required ThreadQuery query}) {
    final resolved = query.filter == ThreadFilter.resolved;
    final searching = query.term != null;
    final data = list.valueOrNull;
    if (data != null) {
      final count = resolved || searching ? null : data.counts.open;
      return [
        GSection(
          key: const Key('messages.direct'),
          title: count == null || count == 0 ? "To'g'ridan-to'g'ri" : "To'g'ridan-to'g'ri\u00A0·\u00A0$count",
          child: data.items.isEmpty
              ? GNote(
                  key: const Key('messages.direct.empty'),
                  text: searching
                      ? "Qidiruv bo'yicha murojaat topilmadi."
                      : resolved
                      ? "Hal qilingan murojaat yo'q."
                      : "Ota-onalar sizga Parvoz Parents ilovasidan to'g'ridan-to'g'ri yozganda shu yerda ko'rinadi.",
                )
              : GList(
                  children: [
                    for (final thread in data.items)
                      LeaderThreadRow(
                        key: Key('messages.direct.${thread.id}'),
                        thread: thread,
                        staffPrefix: 'Siz: ',
                        showUnread: true,
                        onTap: () => context.push(AppRoutes.leaderThread(thread.id)),
                      ),
                  ],
                ),
        ),
        if (data.hasMore)
          GButton(
            key: const Key('messages.direct.more'),
            label: "Yana ko'rsatish",
            kind: GButtonKind.ghost,
            loading: data.isLoadingMore,
            onPressed: data.isLoadingMore
                ? null
                : () => _loadMore(ref.read(threadListProvider(query).notifier).loadMore),
          ),
      ];
    }
    final error = list.hasError && !list.isLoading ? list.error : null;
    if (error != null) {
      return [
        GNote(
          key: const Key('messages.direct.error'),
          kind: GNoteKind.warn,
          text: error is ApiFailure ? failureText(error) : "Suhbatlarni yuklab bo'lmadi.",
        ),
        GButton(
          label: 'Qayta urinish',
          kind: GButtonKind.ghost,
          onPressed: () => ref
            ..invalidate(threadListProvider(query))
            ..invalidate(threadSummaryProvider),
        ),
      ];
    }
    return const [LeaderLoading()];
  }

  /// Avtomatik yuklangan sahifalar (`bo'lim:sahifa`): xato bo'lsa qayta-qayta so'ralmaydi.
  final Set<String> _autoLoaded = {};

  void _autoLoadNext({required bool guardians, required LeaderPage<Announcement> page}) {
    if (page.isLoadingMore || !_autoLoaded.add('$guardians:${page.page}')) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_loadMore(ref.read(announcementListProvider.notifier).loadMore));
    });
  }

  /// E'lonlar: [guardians] — ota-onalarga (butun maktab, sinflar), aks holda — xodimlarga.
  List<Widget> _announcements({required bool guardians}) {
    final list = ref.watch(announcementListProvider);
    final data = list.valueOrNull;
    if (data != null) {
      final items = data.items.where((item) => item.target.toGuardians == guardians).toList();
      // Bitta sahifada ikkala auditoriya aralash: bu bo'limga qator chiqmagan, lekin sahifa bor — «yuborilmagan» deyilmaydi,
      // keyingisi o'zi yuklanadi (har sahifa bir marta; xato bo'lsa — «Yana ko'rsatish»).
      final pendingMore = items.isEmpty && data.hasMore;
      if (pendingMore) _autoLoadNext(guardians: guardians, page: data);
      return [
        if (pendingMore && data.isLoadingMore)
          const LeaderLoading()
        else if (items.isEmpty && !data.hasMore)
          GNote(
            key: const Key('announcements.empty'),
            text: guardians ? "Ota-onalarga hali e'lon yuborilmagan." : "Xodimlarga hali e'lon yuborilmagan.",
          )
        else if (items.isNotEmpty)
          GList(
            key: const Key('announcements.list'),
            children: [
              for (final item in items) AnnouncementRow(key: Key('announcement.${item.id}'), announcement: item),
            ],
          ),
        if (data.hasMore && !(pendingMore && data.isLoadingMore))
          GButton(
            key: const Key('announcements.more'),
            label: "Yana ko'rsatish",
            kind: GButtonKind.ghost,
            loading: data.isLoadingMore,
            onPressed: data.isLoadingMore
                ? null
                : () => _loadMore(ref.read(announcementListProvider.notifier).loadMore),
          ),
        GButton(
          key: const Key('announcements.new'),
          label: "Yangi e'lon",
          icon: GIcons.megaphoneSimple,
          kind: GButtonKind.ghost,
          onPressed: () => context.push(AppRoutes.leaderAnnounce),
        ),
      ];
    }
    final error = list.hasError && !list.isLoading ? list.error : null;
    if (error != null) {
      return [
        GNote(
          key: const Key('announcements.error'),
          kind: GNoteKind.warn,
          text: error is ApiFailure ? failureText(error) : "E'lonlarni yuklab bo'lmadi.",
        ),
        GButton(
          label: 'Qayta urinish',
          kind: GButtonKind.ghost,
          onPressed: () => ref.invalidate(announcementListProvider),
        ),
      ];
    }
    return const [LeaderLoading()];
  }
}
