// Sinf varag'idagi (E17) navbat kartalari: «Erta ketish» (kutilayotgan so'rov bo'lsa — «Hozir» belgisi va soni),
// «Ziddiyatlar» (hal qilinmaganlar bo'lsa — «Hozir» va soni) va «Sababli arizalar» (kutilayotganlar soni). Faqat huquqi
// bor sinfda (sinf rahbari: `attendance.earlyExit` / `attendance.correct`); bosilsa — E20 / E23·c / E24 ro'yxati (ustiga
// ochiladi: «Orqaga» — shu sinf varag'i). Kartalar ikki ustunda (kanvasdagi 2 × 2 to'r); katta shriftda ustma-ust.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/conflicts_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class ClassQueueTiles extends ConsumerWidget {
  const ClassQueueTiles({required this.item, required this.classes, super.key});

  final TeacherClass item;
  final TeacherClasses classes;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final exits = classes.canDecideEarlyExits(item);
    final corrections = classes.canCorrect(item);
    if (!exits && !corrections) return const SizedBox.shrink();
    final tiles = [
      if (exits) _exitsTile(context, ref),
      if (corrections) ...[_conflictsTile(context, ref), _noticesTile(context, ref)],
    ];
    if (tiles.length == 1 || usesLargeText(context)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, tile) in tiles.indexed) ...[if (index > 0) const SizedBox(height: 10), tile],
        ],
      );
    }
    // Juft-juft; toq qolgani — yarim kenglikda (to'r buzilmaydi).
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var index = 0; index < tiles.length; index += 2) ...[
          if (index > 0) const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: tiles[index]),
              const SizedBox(width: 10),
              Expanded(child: index + 1 < tiles.length ? tiles[index + 1] : const SizedBox.shrink()),
            ],
          ),
        ],
      ],
    );
  }

  Widget _exitsTile(BuildContext context, WidgetRef ref) {
    final pending = ref.watch(earlyExitsControllerProvider).valueOrNull?.pendingFor(item.id).length;
    return _QueueTile(
      key: const Key('class.exits'),
      icon: GIcons.doorOpen,
      hue: GHue.rose,
      title: 'Erta ketish',
      detail: switch (pending) {
        null => "Bugungi so'rovlar",
        0 => "So'rov yo'q",
        final count => "$count so'rov",
      },
      urgent: (pending ?? 0) > 0,
      onTap: () => context.push(AppRoutes.earlyExits),
    );
  }

  /// Ziddiyat pushi shoshilinch (NOW): «Darsda yo'q» 15 daqiqada ota-onaga boradi — ochig'i bo'lsa «Hozir».
  Widget _conflictsTile(BuildContext context, WidgetRef ref) {
    final open = ref.watch(conflictsControllerProvider).valueOrNull?.forClass(item.id).length;
    return _QueueTile(
      key: const Key('class.conflicts'),
      icon: GIcons.warningCircle,
      hue: GHue.orange,
      title: 'Ziddiyatlar',
      detail: switch (open) {
        null => 'Davomatda',
        0 => "Ziddiyat yo'q",
        final count => '$count\u00A0ta hal qilinmagan',
      },
      urgent: (open ?? 0) > 0,
      onTap: () => context.push(AppRoutes.conflicts),
    );
  }

  Widget _noticesTile(BuildContext context, WidgetRef ref) {
    final pending = ref
        .watch(absenceNoticesControllerProvider)
        .valueOrNull
        ?.pending
        .where((notice) => notice.classId == item.id)
        .length;
    return _QueueTile(
      key: const Key('class.notices'),
      icon: GIcons.sealCheck,
      hue: GHue.sky,
      title: 'Sababli arizalar',
      detail: switch (pending) {
        null => 'Ota-onalardan',
        0 => "Yangi ariza yo'q",
        final count => '$count kutilmoqda',
      },
      onTap: () => context.push(AppRoutes.absenceNotices),
    );
  }
}

/// Kanvasdagi kichik karta: plita, sarlavha, izoh; shoshilinch bo'lsa o'ng tepada «Hozir».
class _QueueTile extends StatelessWidget {
  const _QueueTile({
    required this.icon,
    required this.hue,
    required this.title,
    required this.detail,
    required this.onTap,
    super.key,
    this.urgent = false,
  });

  final GIconData icon;
  final GHue hue;
  final String title;
  final String detail;
  final bool urgent;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    semanticLabel: [title, if (urgent) 'Hozir', detail].join(', '),
    pressedScale: .985,
    onTap: onTap,
    child: GGlass(
      radius: 20,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GTile(icon: icon, hue: hue, size: 36),
              const SizedBox(width: 8),
              // Belgi qolgan butun kenglikni oladi (o'ngga tekislangan) — «Hozir» qisqarmaydi.
              Expanded(
                child: urgent
                    ? const Align(
                        alignment: Alignment.centerRight,
                        child: GChip(label: 'Hozir', icon: GIcons.timer, kind: GChipKind.sos),
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ),
          const SizedBox(height: 12),
          WordSafeText(
            title,
            style: GText.onest(15, weight: FontWeight.w600),
            maxLines: usesLargeText(context) ? 2 : 1,
          ),
          const SizedBox(height: 2),
          Text(detail, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
        ],
      ),
    ),
  );
}
