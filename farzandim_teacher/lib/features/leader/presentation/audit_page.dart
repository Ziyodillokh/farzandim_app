// «Audit jurnali» (TZ U61, dizayn D18): telefon va paneldagi har amal — kanal bo'yicha filtr, kunlar bo'yicha guruh,
// sahifalab. Yozuvlar faqat o'qiladi. «Ustoz kafolati»: xodim bo'yicha filtr / qidiruv yo'q, oddiy xodim — roli (server).
// «Sezgir» filtri — backendda yo'q, shu sababli ko'rsatilmaydi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart' show tashkentDayKey;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/audit_parts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

const List<AuditChannel?> _channels = [null, AuditChannel.mobile, AuditChannel.panel, AuditChannel.system];

class LeaderAuditPage extends ConsumerStatefulWidget {
  const LeaderAuditPage({super.key});

  @override
  ConsumerState<LeaderAuditPage> createState() => _LeaderAuditPageState();
}

class _LeaderAuditPageState extends ConsumerState<LeaderAuditPage> {
  AuditChannel? _channel;
  String? _moreError;

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderManage);

  Future<void> _refresh() async {
    setState(() => _moreError = null);
    ref.invalidate(auditListProvider(_channel));
    try {
      await ref.read(auditListProvider(_channel).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _loadMore() async {
    setState(() => _moreError = null);
    try {
      await ref.read(auditListProvider(_channel).notifier).loadMore();
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _moreError = failureText(failure));
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(auditListProvider(_channel));
    final myName = ref.watch(staffMeProvider).valueOrNull?.fullName;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: 'Audit jurnali',
          leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
        ),
        children: [
          LeaderFilterChips<AuditChannel?>(
            key: const Key('audit.channel'),
            options: _channels,
            selected: _channel,
            onChanged: (channel) => setState(() {
              _channel = channel;
              _moreError = null;
            }),
            labelOf: channelFilterLabel,
            keyOf: (channel) => channel?.name ?? 'all',
          ),
          ...leaderListChildren(
            list,
            keyPrefix: 'audit',
            errorText: "Audit jurnalini yuklab bo'lmadi.",
            onRetry: () => ref.invalidate(auditListProvider(_channel)),
            content: (page) => [
              if (page.items.isEmpty)
                GNote(
                  key: const Key('audit.empty'),
                  kind: GNoteKind.plain,
                  icon: GIcons.clipboardText,
                  text: _channel == null ? "Jurnalda hali yozuv yo'q." : "Bu bo'limda yozuv yo'q.",
                ),
              for (final day in _byDay(page.items))
                GSection(
                  key: Key('audit.day.${day.key}'),
                  title: auditDayTitle(day.entries.first.at, DateTime.now()),
                  child: GList(
                    children: [
                      for (final entry in day.entries)
                        AuditRow(key: Key('audit.${entry.id}'), entry: entry, myName: myName),
                    ],
                  ),
                ),
              if (page.hasMore)
                LeaderMoreButton(
                  key: const Key('audit.more'),
                  loading: page.isLoadingMore,
                  error: _moreError,
                  onPressed: _loadMore,
                ),
              if (page.items.isNotEmpty)
                Row(
                  key: const Key('audit.footer'),
                  children: [
                    const GIcon(GIcons.lockSimple, size: 15, color: GColors.textFaint),
                    const SizedBox(width: 6),
                    Expanded(child: Text("Yozuvni hech kim o'chira olmaydi", style: GText.meta)),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }
}

typedef _Day = ({String key, List<AuditEntry> entries});

/// Yangisi birinchi keladi — ketma-ket bir kundagilar bitta guruh (Toshkent kuni bo'yicha).
List<_Day> _byDay(List<AuditEntry> items) {
  final days = <_Day>[];
  for (final entry in items) {
    final key = tashkentDayKey(entry.at);
    if (days.isNotEmpty && days.last.key == key) {
      days.last.entries.add(entry);
    } else {
      days.add((key: key, entries: [entry]));
    }
  }
  return days;
}
