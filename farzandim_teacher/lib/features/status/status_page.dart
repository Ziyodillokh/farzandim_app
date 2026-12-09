// Holat ekranlari: to'siq (TZ E31 — sessiya saqlanadi, «Qayta urinish») va majburiy yangilash. Ko'rinish — dizayn E31
// andozasi ([StatusView]).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/status/status_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class BlockedPage extends ConsumerWidget {
  const BlockedPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final code = ref.watch(appGateProvider.select((gate) => gate.blockCode));
    final (icon, hue, title) = _blockLook(code);
    return StatusView(
      icon: icon,
      hue: hue,
      title: title,
      message: code == null ? '' : blockText(code),
      actions: [
        GButton(
          key: const Key('blocked.retry'),
          label: 'Qayta urinish',
          icon: GIcons.arrowCounterClockwise,
          onPressed: ref.read(appGateProvider.notifier).retryBlocked,
        ),
        GButton(
          label: 'Ilovadan chiqish',
          kind: GButtonKind.ghost,
          size: GButtonSize.second,
          icon: GIcons.signOut,
          onPressed: ref.read(parvozCoreProvider).session.signOut,
        ),
      ],
    );
  }
}

/// To'siq turi bo'yicha belgi, rang va qisqa sarlavha. Batafsil izoh — [blockText].
(GIconData, GHue, String) _blockLook(String? code) => switch (code) {
  ApiErrorCode.mobilePanelOnly => (GIcons.shieldCheck, GHue.blue, 'Faqat maktab panelida'),
  ApiErrorCode.mobileNoAssignment => (GIcons.users, GHue.teal, "Hali sinfingiz yo'q"),
  ApiErrorCode.appDisabled => (GIcons.pause, GHue.gold, 'Ilova vaqtincha yopiq'),
  ApiErrorCode.schoolSuspended => (GIcons.buildings, GHue.orange, "Xizmat to'xtatilgan"),
  ApiErrorCode.staffInactive => (GIcons.userCircle, GHue.rose, 'Hisob faol emas'),
  _ => (GIcons.prohibit, GHue.slate, 'Kirish cheklangan'),
};

class UpdatePage extends ConsumerWidget {
  const UpdatePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final update = ref.watch(appGateProvider.select((gate) => gate.update));
    final minVersion = update?.minVersion;
    return StatusView(
      icon: GIcons.downloadSimple,
      hue: GHue.blue,
      title: 'Yangilash kerak',
      message: minVersion == null
          ? "Ilovaning yangi versiyasini o'rnating."
          : "Ilovaning yangi versiyasini o'rnating (kamida $minVersion).",
      details: switch (update?.storeUrl) {
        final url? => SelectableText(
          url,
          textAlign: TextAlign.center,
          style: GText.caption.copyWith(color: GColors.link),
        ),
        null => null,
      },
    );
  }
}
