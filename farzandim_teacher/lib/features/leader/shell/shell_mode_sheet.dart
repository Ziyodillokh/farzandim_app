// Rejim almashtirgich (dizayn D02, TZ U52): ikki vakolatli xodim — direktor dars ham o'tsa — «Rahbar» va «Ustoz» orasida
// o'tadi. Rahbar «Maktab» idagi avatar varaqni ochadi; o'qituvchi rejimidan — Profil → «Rejim». Bitta vakolat bo'lsa
// ko'rinmaydi. Tanlov eslab qolinadi; push o'z rejimini ochadi.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Rejim varag'i (D02). [current] — xodim hozir turgan qobiq.
Future<void> showShellModeSheet(BuildContext context, {required AppShell current}) =>
    showGSheet<void>(context, builder: (_) => ShellModeSheet(current: current));

class ShellModeSheet extends StatelessWidget {
  const ShellModeSheet({required this.current, super.key});

  final AppShell current;

  @override
  Widget build(BuildContext context) {
    final router = GoRouter.of(context);
    return Column(
      key: const Key('shellMode.sheet'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            const GTile(icon: GIcons.userSwitch, size: 48),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('REJIM', style: GText.label.copyWith(color: GColors.link)),
                  const SizedBox(height: 4),
                  Text('Qaysi rejimda ishlaysiz?', style: GText.h3, maxLines: 2, overflow: TextOverflow.ellipsis),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        ShellModeOptions(
          current: current,
          onChosen: (shell) {
            Navigator.of(context).pop();
            router.go(shellHome(shell));
          },
        ),
        const SizedBox(height: 14),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.only(top: 2),
              child: GIcon(GIcons.info, size: 16, color: GColors.textMuted),
            ),
            const SizedBox(width: 8),
            Expanded(child: Text("Tanlov eslab qolinadi; push o'z rejimini ochadi.", style: GText.caption)),
          ],
        ),
        const SizedBox(height: 14),
        GButton(
          key: const Key('shellMode.profile'),
          label: 'Profil va xavfsizlik',
          kind: GButtonKind.ghost,
          size: GButtonSize.md,
          icon: GIcons.userCircle,
          onPressed: () {
            Navigator.of(context).pop();
            unawaited(router.push(AppRoutes.profile));
          },
        ),
      ],
    );
  }
}

/// Ikki variant — «Rahbar» va «Ustoz». Tanlash eslab qolinadi, so'ng [onChosen] o'sha qobiqni ochadi.
class ShellModeOptions extends ConsumerWidget {
  const ShellModeOptions({required this.onChosen, super.key, this.current});

  final ValueChanged<AppShell> onChosen;

  /// Belgilangan variant; `null` — eslab qolingan rejim.
  final AppShell? current;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = current ?? ref.watch(shellModeProvider).home;
    void choose(AppShell shell) {
      ref.read(shellModeProvider.notifier).choose(shell);
      onChosen(shell);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        GOption(
          key: const Key('shellMode.leader'),
          label: 'Rahbar',
          subtitle: "Butun maktab · 4 bo'lim",
          leading: const GTile(icon: GIcons.buildings, hue: GHue.gold),
          selected: selected == AppShell.leader,
          onTap: () => choose(AppShell.leader),
        ),
        const SizedBox(height: 10),
        GOption(
          key: const Key('shellMode.teacher'),
          label: 'Ustoz',
          subtitle: 'Darslar, uy ishi va sinflarim',
          leading: const GTile(icon: GIcons.bookOpenText),
          selected: selected == AppShell.teacher,
          onTap: () => choose(AppShell.teacher),
        ),
      ],
    );
  }
}

/// Profildagi «Rejim» bo'limi (D19 dan) — o'qituvchi rejimidan rahbarga qaytish yo'li. Profil uni faqat ikki vakolatli
/// xodimga ko'rsatadi (`ShellMode.canSwitch`).
class ShellModeSection extends StatelessWidget {
  const ShellModeSection({super.key});

  @override
  Widget build(BuildContext context) => GSection(
    key: const Key('profile.mode'),
    title: 'Rejim',
    child: ShellModeOptions(onChosen: (shell) => context.go(shellHome(shell))),
  );
}
