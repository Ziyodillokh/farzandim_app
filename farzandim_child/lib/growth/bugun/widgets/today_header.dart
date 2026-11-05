// B01 sarlavhasi: avatar, salomlashuv va ism, bildirishnomalar, SOS.

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/design/design.dart';
import 'package:farzandim_child/features/notifications/presentation/providers/notifications_providers.dart';
import 'package:farzandim_child/features/pairing/presentation/providers/pairing_provider.dart';
import 'package:farzandim_child/growth/growth_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Kun vaqtiga qarab salomlashuv kaliti.
String greetingKey(DateTime now) {
  final hour = now.hour;
  if (hour >= 5 && hour < 11) return 'g5.today.greeting.morning';
  if (hour >= 11 && hour < 17) return 'g5.today.greeting.day';
  if (hour >= 17 && hour < 23) return 'g5.today.greeting.evening';
  return 'g5.today.greeting.night';
}

/// To'liq ismdan birinchi ism («Aziza Karimova» → «Aziza»).
String firstName(String? fullName) {
  final trimmed = fullName?.trim() ?? '';
  if (trimmed.isEmpty) return '';
  return trimmed.split(RegExp(r'\s+')).first;
}

class TodayHeader extends ConsumerWidget {
  const TodayHeader({super.key, required this.now});

  final DateTime now;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = firstName(ref.watch(pairingStateProvider).childName);
    final unread = ref.watch(unreadNotificationsCountProvider).valueOrNull ?? 0;
    final shownName = name.isEmpty ? 'g5.today.friend'.tr() : name;
    return Row(
      children: [
        _Avatar(initial: shownName.characters.first.toUpperCase()),
        const SizedBox(width: 12),
        Expanded(
          child: Semantics(
            header: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  greetingKey(now).tr(),
                  style: GText.onest(13, color: GColors.textMuted),
                ),
                const SizedBox(height: 2),
                Text(
                  '$shownName!',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: GText.display(20),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 12),
        GIconButton(
          icon: GIcons.bell,
          label: unread > 0
              ? 'g5.today.notificationsNew'.tr(namedArgs: {'count': '$unread'})
              : 'g5.today.notifications'.tr(),
          badge: unread > 0,
          badgeColor: const Color(0xFF38BDF8),
          onPressed: () => GrowthLinks.notifications(context),
        ),
        const SizedBox(width: 8),
        SosPill(onTap: () => GrowthLinks.sos(context)),
      ],
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.initial});

  final String initial;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: 44,
        height: 44,
        padding: const EdgeInsets.all(2),
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          gradient: SweepGradient(
            startAngle: 3.66,
            endAngle: 3.66 + 6.2832,
            colors: [
              GColors.sky,
              Color(0xFF3B6BFF),
              Color(0xFF1E3A9E),
              GColors.sky,
            ],
          ),
        ),
        child: Container(
          decoration: const BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              center: Alignment(-.4, -.5),
              colors: [Color(0xFF22366B), Color(0xFF0A1228)],
            ),
          ),
          alignment: Alignment.center,
          child: Text(initial, style: GText.display(15)),
        ),
      ),
    );
  }
}

/// SOS tugmasi (B01, B03): pushti chip ko'rinishida, 48px.
class SosPill extends StatelessWidget {
  const SosPill({super.key, required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GPressable(
      onTap: onTap,
      semanticLabel: 'g5.today.sos'.tr(),
      child: Container(
        height: GSpace.minTap,
        padding: const EdgeInsets.symmetric(horizontal: 15),
        decoration: BoxDecoration(
          color: GChipKind.sos.fill,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: GChipKind.sos.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 7,
              height: 7,
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                color: Color(0xFFFB7185),
                boxShadow: [BoxShadow(color: Color(0xFFFB7185), blurRadius: 8)],
              ),
            ),
            const SizedBox(width: 7),
            Text(
              'SOS',
              style: GText.display(
                12,
                weight: FontWeight.w700,
              ).copyWith(color: GChipKind.sos.text, letterSpacing: 12 * .08),
            ),
          ],
        ),
      ),
    );
  }
}
