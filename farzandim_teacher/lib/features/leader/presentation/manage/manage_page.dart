// «Boshqaruv» (TZ U57–U61, dizayn D10): tepada School Mode holati (favqulodda rejim yoqilgan bo'lsa — qizil tasma va
// «Qaytarish»), bo'limlar plitkada (Xodimlar, To'lovlar, Hisobotlar, Audit), pastda — faqat panelda qoladiganlar.
// Plitka faqat ruxsat bo'lsa ko'rinadi (direktor va admin to'plami har xil).
//
// Dizayndagi «O'quvchilar» va «Eslatmalar» plitkalari yo'q: telefonda o'quvchilar ro'yxati / qidiruv va eslatmalar yo'li
// serverda yo'q. O'quvchi kartasi sinf ichidan ochiladi (Davomat → sinf → o'quvchi).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show countOf;
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/school_mode_card.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ManagePage extends ConsumerWidget {
  const ManagePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(staffMeProvider).valueOrNull;
    bool can(String permission) => leaderCan(me, permission);
    final seesMode = can(LeaderPermission.schoolModeView);
    final emergency = seesMode ? ref.watch(schoolModeOverviewProvider).valueOrNull?.emergency : null;
    final staffCount = can(LeaderPermission.staffView) ? ref.watch(leaderStaffListProvider).valueOrNull?.total : null;

    Future<void> refresh() async {
      ref
        ..invalidate(staffMeProvider)
        ..invalidate(schoolModeOverviewProvider)
        ..invalidate(leaderStaffListProvider);
      if (!seesMode) return;
      try {
        await ref.read(schoolModeOverviewProvider.future);
      } on ApiFailure {
        return;
      }
    }

    final tiles = [
      if (can(LeaderPermission.staffView))
        ManageTile(
          key: const Key('manage.tile.staff'),
          icon: GIcons.usersThree,
          hue: GHue.blue,
          title: 'Xodimlar',
          subtitle: staffCount == null ? 'Ilova va vakolatlar' : countOf(staffCount, 'kishi'),
          onTap: () => context.push(AppRoutes.leaderStaff),
        ),
      if (can(LeaderPermission.paymentsView))
        ManageTile(
          key: const Key('manage.tile.payments'),
          icon: GIcons.coins,
          hue: GHue.green,
          title: "To'lovlar",
          subtitle: "So'rovlar va tushum",
          onTap: () => context.push(AppRoutes.leaderPayments),
        ),
      if (can(LeaderPermission.reportsView))
        ManageTile(
          key: const Key('manage.tile.reports'),
          icon: GIcons.chartLineUp,
          hue: GHue.gold,
          title: 'Hisobotlar',
          subtitle: 'Hafta, oy',
          onTap: () => context.push(AppRoutes.leaderReports),
        ),
      if (can(LeaderPermission.auditView))
        ManageTile(
          key: const Key('manage.tile.audit'),
          icon: GIcons.listChecks,
          hue: GHue.teal,
          title: 'Audit',
          subtitle: 'Kim nima qildi',
          onTap: () => context.push(AppRoutes.leaderAudit),
        ),
    ];

    return GScreen(
      key: const Key('manage'),
      onRefresh: refresh,
      top: const GTopBar(title: 'Boshqaruv'),
      children: [
        if (emergency != null && emergency.active)
          EmergencyBand(emergency: emergency, canRestore: can(LeaderPermission.emergency)),
        if (seesMode)
          SchoolModeCard(
            onEmergency: can(LeaderPermission.emergency) ? () => context.push(AppRoutes.leaderEmergency) : null,
          ),
        if (tiles.isNotEmpty)
          GSection(
            title: "Bo'limlar",
            child: ManageTileGrid(tiles: tiles),
          ),
        if (!seesMode && tiles.isEmpty)
          const GNote(
            key: Key('manage.nothing'),
            kind: GNoteKind.plain,
            icon: GIcons.lockSimple,
            text: "Bu bo'limlar vakolatingizga kirmaydi.",
          ),
        const GNote(
          key: Key('manage.panelOnly'),
          kind: GNoteKind.plain,
          icon: GIcons.laptop,
          text:
              "O'quvchi kartasi — Davomat → sinf → o'quvchi. Eslatmalar, jadval, import va sozlamalar — Maktab "
              'panelida.',
        ),
      ],
    );
  }
}
