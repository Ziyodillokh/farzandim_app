// «Xabarlar» tabi (TZ U13, dizayn E09): menga yozilgan ota-ona murojaatlari — «Ochiq» / «Hal qilingan», qidiruv,
// sahifalab yuklash. Qatorda: ota-ona, o'quvchi va sinf, oxirgi murojaat mavzusi, oxirgi xabar va o'qilmagan belgisi.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Qidiruv har harfda emas — yozib bo'lgach yuboriladi.
const _searchDelay = Duration(milliseconds: 350);

class MessagesPage extends ConsumerStatefulWidget {
  const MessagesPage({super.key});

  @override
  ConsumerState<MessagesPage> createState() => _MessagesPageState();
}

class _MessagesPageState extends ConsumerState<MessagesPage> {
  final _searchController = TextEditingController();
  ThreadFilter _filter = ThreadFilter.open;
  String _search = '';
  bool _searching = false;
  Timer? _debounce;

  /// «Ochiq · N»: ro'yxat qayta yuklanayotganda ham oxirgi ma'lum son.
  int? _openCount;

  ThreadQuery get _query => ThreadQuery(_filter, search: _search);

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _toggleSearch() {
    _debounce?.cancel();
    setState(() {
      _searching = !_searching;
      if (!_searching) {
        _searchController.clear();
        _search = '';
      }
    });
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(_searchDelay, () {
      if (mounted) setState(() => _search = value);
    });
  }

  /// Eski qatorlar ko'rinib turadi; yangilab bo'lmasa — xabar (ro'yxat bo'sh bo'lsa xato ro'yxatning o'zida).
  Future<void> _refresh() async {
    final query = _query;
    final messenger = ScaffoldMessenger.of(context);
    ref.invalidate(threadListProvider(query));
    try {
      await ref.read(threadListProvider(query).future);
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  Future<void> _loadMore() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(threadListProvider(_query).notifier).loadMore();
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(threadListProvider(_query));
    final openCount = _openCount = list.valueOrNull?.counts.open ?? _openCount;
    return GScreen(
      onRefresh: _refresh,
      top: GTopBar(
        title: 'Xabarlar',
        actions: [
          GIconButton(
            key: const Key('messages.search'),
            icon: _searching ? GIcons.x : GIcons.magnifyingGlass,
            label: _searching ? 'Qidiruvni yopish' : 'Qidirish',
            onPressed: _toggleSearch,
          ),
        ],
      ),
      children: [
        GSegmented<ThreadFilter>(
          key: const Key('messages.filter'),
          options: const [ThreadFilter.open, ThreadFilter.resolved],
          selected: _filter,
          onChanged: (filter) => setState(() => _filter = filter),
          labelOf: (filter) => switch (filter) {
            ThreadFilter.open => openCount == null ? 'Ochiq' : 'Ochiq · $openCount',
            ThreadFilter.resolved => 'Hal qilingan',
            ThreadFilter.all => 'Barchasi',
          },
        ),
        if (_searching)
          GTextField(
            key: const Key('messages.searchField'),
            label: 'Qidirish',
            hint: "Ota-ona yoki o'quvchi ismi",
            controller: _searchController,
            autofocus: true,
            textInputAction: TextInputAction.search,
            onChanged: _onSearchChanged,
          ),
        ..._body(list),
      ],
    );
  }

  /// Qayta yuklanayotganda (qator ochilgandan keyin, tortib yangilash) eski qatorlar ko'rinib turadi.
  List<Widget> _body(AsyncValue<ThreadListState> list) => switch (list) {
    AsyncValue(valueOrNull: final value?) when value.items.isEmpty => [
      GNote(key: const Key('messages.empty'), text: _emptyText()),
    ],
    AsyncValue(valueOrNull: final value?) => [
      GList(
        children: [
          for (final thread in value.items)
            _ThreadRow(
              thread: thread,
              onTap: () => context.push(AppRoutes.thread(thread.id)),
            ),
        ],
      ),
      if (value.hasMore)
        GButton(
          key: const Key('messages.more'),
          label: "Yana ko'rsatish",
          kind: GButtonKind.ghost,
          loading: value.isLoadingMore,
          onPressed: value.isLoadingMore ? null : _loadMore,
        ),
    ],
    AsyncError(:final error) when !list.isLoading => [
      GNote(
        key: const Key('messages.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureText(error) : "Xabarlarni yuklab bo'lmadi.",
      ),
      GButton(label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: _refresh),
    ],
    _ => const [
      Padding(
        padding: EdgeInsets.all(32),
        child: Center(child: CircularProgressIndicator()),
      ),
    ],
  };

  String _emptyText() {
    if (_query.term != null) return "Bu qidiruv bo'yicha suhbat topilmadi.";
    return switch (_filter) {
      ThreadFilter.resolved => "Hal qilingan murojaat yo'q.",
      _ =>
        "Ochiq murojaat yo'q. Ota-onalar Parvoz Parents ilovasidagi «Maktab bilan bog'lanish» orqali yozganda shu yerda "
            "ko'rinadi.",
    };
  }
}

class _ThreadRow extends StatelessWidget {
  const _ThreadRow({required this.thread, required this.onTap});

  final ParentThread thread;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final unread = thread.unread > 0;
    final preview = thread.preview;
    final topic = preview?.topic;
    final previewText = preview == null
        ? ''
        : preview.author == MessageAuthor.staff
        ? 'Siz: ${preview.text}'
        : preview.text;
    return MergeSemantics(
      child: GPressable(
        key: Key('messages.thread.${thread.id}'),
        onTap: onTap,
        pressedScale: .985,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GAvatar(initials: initialsOf(thread.guardianName), hue: avatarHue(thread.guardianName)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            thread.guardianName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GText.itemTitle.copyWith(color: unread ? GColors.text : GColors.textLabel),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(listTimeText(thread.lastMessageAt, DateTime.now()), style: GText.meta),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            studentLine(thread),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GText.caption,
                          ),
                        ),
                        if (topic != null) ...[const SizedBox(width: 8), Flexible(child: TopicTag(topic: topic))],
                      ],
                    ),
                    if (previewText.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              previewText,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: GText.onest(14, color: GColors.textBody),
                            ),
                          ),
                          if (unread) ...[
                            const SizedBox(width: 8),
                            Semantics(
                              label: "${thread.unread} ta o'qilmagan",
                              child: Container(
                                key: Key('messages.unread.${thread.id}'),
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(color: GColors.primary, shape: BoxShape.circle),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Murojaat mavzusi: rangli nuqta + nom (dizayn `topic()`).
class TopicTag extends StatelessWidget {
  const TopicTag({required this.topic, super.key});

  final ParentTopic topic;

  @override
  Widget build(BuildContext context) {
    final hue = topicHue(topic);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 6,
          height: 6,
          decoration: BoxDecoration(color: hue.icon, shape: BoxShape.circle),
        ),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            topicLabel(topic),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: GText.onest(13, weight: FontWeight.w600, color: hue.icon),
          ),
        ),
      ],
    );
  }
}
