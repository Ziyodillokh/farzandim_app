// Sinf varag'idagi (E17) navbat kartalari: «Erta ketish» (kutilayotgan so'rov bo'lsa — «Hozir» belgisi va soni) va
// «Sababli arizalar» (kutilayotganlar soni). Faqat huquqi bor sinfda (sinf rahbari: `attendance.earlyExit` /
// `attendance.correct`); bosilsa — E20 / E24 ro'yxati (ustiga ochiladi: «Orqaga» — shu sinf varag'i). Katta shriftda
// kartalar ustma-ust.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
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
    final notices = classes.canCorrect(item);
    if (!exits && !notices) return const SizedBox.shrink();
    final pendingExits = exits ? ref.watch(earlyExitsControllerProvider).valueOrNull?.pendingFor(item.id).length : null;
    final pendingNotices = notices
        ? ref
              .watch(absenceNoticesControllerProvider)
              .valueOrNull
              ?.pending
              .where((notice) => notice.classId == item.id)
              .length
        : null;
    final tiles = [
      if (exits)
        _QueueTile(
          key: const Key('class.exits'),
          icon: GIcons.doorOpen,
          hue: GHue.rose,
          title: 'Erta ketish',
          detail: switch (pendingExits) {
            null => "Bugungi so'rovlar",
            0 => "So'rov yo'q",
            final count => "$count so'rov",
          },
          urgent: (pendingExits ?? 0) > 0,
          onTap: () => context.push(AppRoutes.earlyExits),
        ),
      if (notices)
        _QueueTile(
          key: const Key('class.notices'),
          icon: GIcons.sealCheck,
          hue: GHue.sky,
          title: 'Sababli arizalar',
          detail: switch (pendingNotices) {
            null => 'Ota-onalardan',
            0 => "Yangi ariza yo'q",
            final count => '$count kutilmoqda',
          },
          onTap: () => context.push(AppRoutes.absenceNotices),
        ),
    ];
    if (tiles.length == 1 || usesLargeText(context)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, tile) in tiles.indexed) ...[if (index > 0) const SizedBox(height: 10), tile],
        ],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(child: tiles.first),
        const SizedBox(width: 10),
        Expanded(child: tiles.last),
      ],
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
