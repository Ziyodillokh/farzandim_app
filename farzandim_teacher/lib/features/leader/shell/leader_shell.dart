// Rahbar qobig'i (dizayn 4-qism): xodim qobig'i rahbar tablari bilan; «Xabarlar» tabida e'tibor kutayotganlar nishoni
// (`application/leader_inbox_badge.dart`). Nishon ilova oldingi planga qaytganda va oldingi planda tegishli push
// kelganda yangilanadi: ota-onadan yangi xabar (`PARENT_MESSAGE`) — o'qilmaganlar, rahbariyatga bildirilgan suhbat
// (`THREAD_ESCALATED`) — ochiq bildirilganlar.

import 'dart:async';

import 'package:farzandim_teacher/app/push_arrivals.dart';
import 'package:farzandim_teacher/core/push/push_routes.dart' show StaffPushData;
import 'package:farzandim_teacher/features/leader/application/leader_inbox_badge.dart';
import 'package:farzandim_teacher/features/leader/shell/leader_tabs.dart';
import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:farzandim_teacher/features/shell/staff_shell.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderShell extends ConsumerStatefulWidget {
  const LeaderShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  @override
  ConsumerState<LeaderShell> createState() => _LeaderShellState();
}

class _LeaderShellState extends ConsumerState<LeaderShell> {
  late final AppLifecycleListener _lifecycle;
  late final StreamSubscription<PushOpen> _pushes;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: () => refreshLeaderInboxBadge(ref));
    _pushes = ref.read(pushArrivalsProvider).stream.listen(_onPush);
  }

  void _onPush(PushOpen push) {
    if (!mounted || push.type != StaffPushData.staffPush) return;
    switch (push.data['kind']) {
      case StaffPushData.parentMessage:
        ref.invalidate(threadSummaryProvider);
      case StaffPushData.threadEscalated:
        ref.invalidate(leaderEscalationsOpenProvider);
    }
  }

  @override
  void dispose() {
    unawaited(_pushes.cancel());
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => StaffShell(
    navigationShell: widget.navigationShell,
    tabs: leaderTabItems(messages: ref.watch(leaderInboxBadgeProvider).total),
  );
}
