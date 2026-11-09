// Xabarlar tabi (`/inbox`): farzandlar bilan chatlar va bildirishnomalar bir
// joyda — tepada ikki bo'limli almashtirgich (har birida o'qilmaganlar soni).
// Yangi chat xabari bo'lsa chatlar, aks holda o'qilmagan bildirishnoma bo'lsa
// bildirishnomalar birinchi ochiladi.

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim/features/chat/presentation/screens/chat_list_screen.dart';
import 'package:farzandim/features/home/presentation/home_shell.dart';
import 'package:farzandim/features/notifications/presentation/providers/notifications_provider.dart';
import 'package:farzandim/features/notifications/presentation/screens/notifications_screen.dart';
import 'package:farzandim/shared/widgets/parvoz_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

class InboxScreen extends ConsumerStatefulWidget {
  const InboxScreen({super.key});

  @override
  ConsumerState<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends ConsumerState<InboxScreen> {
  int? _index;

  @override
  Widget build(BuildContext context) {
    final chats = ref.watch(chatUnreadTotalProvider);
    final notifications = ref.watch(unreadCountProvider);
    final index = _index ?? (chats == 0 && notifications > 0 ? 1 : 0);
    const bodyPadding = EdgeInsets.fromLTRB(16, 6, 16, kHomeNavReserve);
    return Scaffold(
      backgroundColor: ParvozColors.bg,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 14),
              child: Semantics(
                header: true,
                child: Text(
                  'home.inbox.title'.tr(),
                  style: GoogleFonts.unbounded(
                    fontSize: 26,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
              child: _Segments(
                index: index,
                labels: [
                  ('home.inbox.chats'.tr(), chats),
                  ('home.inbox.notifications'.tr(), notifications),
                ],
                onChanged: (i) {
                  HapticFeedback.selectionClick();
                  setState(() => _index = i);
                },
              ),
            ),
            Expanded(
              child: IndexedStack(
                index: index,
                children: const [
                  ChatListBody(padding: bodyPadding),
                  NotificationsBody(padding: bodyPadding),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ikki bo'limli shisha almashtirgich (har bo'limda son belgisi).
class _Segments extends StatelessWidget {
  const _Segments({
    required this.index,
    required this.labels,
    required this.onChanged,
  });

  final int index;
  final List<(String, int)> labels;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 50,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(25),
        color: Colors.white.withValues(alpha: .06),
        border: Border.all(color: Colors.white.withValues(alpha: .1)),
      ),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++)
            Expanded(
              child: Semantics(
                button: true,
                selected: i == index,
                child: GestureDetector(
                  onTap: () => onChanged(i),
                  behavior: HitTestBehavior.opaque,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    curve: Curves.easeOut,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(21),
                      color: i == index
                          ? ParvozColors.blue
                          : Colors.transparent,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(
                          child: Text(
                            labels[i].$1,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.poppins(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: i == index
                                  ? Colors.white
                                  : Colors.white.withValues(alpha: .6),
                            ),
                          ),
                        ),
                        if (labels[i].$2 > 0) ...[
                          const SizedBox(width: 6),
                          Container(
                            constraints: const BoxConstraints(minWidth: 20),
                            height: 20,
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: const Color(0xFFFF3B5C),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              labels[i].$2 > 99 ? '99+' : '${labels[i].$2}',
                              style: GoogleFonts.poppins(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                                height: 1,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
