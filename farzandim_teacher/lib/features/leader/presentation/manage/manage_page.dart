// «Boshqaruv» (TZ U57–U61, dizayn D10): tepada School Mode holati (favqulodda rejim yoqilgan bo'lsa — qizil tasma va
// «Qaytarish»; faol istisnolar bo'lsa — «Istisnolar · N» ro'yxatga), bo'limlar plitkada (Xodimlar, O'quvchilar,
// Dars jadvali, To'lovlar, Hisobotlar, Eslatmalar, Audit), pastda — faqat panelda qoladiganlar. Plitka faqat ruxsat
// bo'lsa ko'rinadi (direktor, administrator va zavuch to'plami har xil).
//
// Plitka izohlari — sonlar (yuklanguncha yoki xato bo'lsa — umumiy izoh): «648 · kartasiz 5» (doiradagi o'quvchilar va
// faol kartasizlar), «5 so'rov» (ochiq to'lov cheklari), «3 faol» (kelgusi eslatmalar).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart' show paymentSummaryProvider;
import 'package:farzandim_teacher/features/leader/data/leader_reminders_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_students_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show countOf, dot, nbsp;
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/school_mode_card.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// «648 · kartasiz 5»; hammasida karta bo'lsa — «648 · kartalar joyida».
String studentsTileText(StudentsSummary summary) => summary.withoutCard > 0
    ? '${summary.total}${dot}kartasiz$nbsp${summary.withoutCard}'
    : '${summary.total}${dot}kartalar joyida';

/// «5 so'rov» yoki «So'rov yo'q».
String paymentsTileText(int open) => open > 0 ? countOf(open, "so'rov") : "So'rov yo'q";

/// «3 faol» yoki «Faol yo'q».
String remindersTileText(int active) => active > 0 ? countOf(active, 'faol') : "Faol yo'q";

class ManagePage extends ConsumerWidget {
  const ManagePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(staffMeProvider).valueOrNull;
    bool can(String permission) => leaderCan(me, permission);
    final seesMode = can(LeaderPermission.schoolModeView);
    final emergency = seesMode ? ref.watch(schoolModeOverviewProvider).valueOrNull?.emergency : null;
    final staffCount = can(LeaderPermission.staffView) ? ref.watch(leaderStaffListProvider).valueOrNull?.total : null;
    final students = can(LeaderPermission.studentsView) ? ref.watch(studentsSummaryProvider).valueOrNull : null;
    final openChecks = can(LeaderPermission.paymentsView)
        ? ref.watch(paymentSummaryProvider).valueOrNull?.openVerifications
        : null;
    final reminders = can(LeaderPermission.remindersManage) ? ref.watch(leaderRemindersProvider).valueOrNull : null;

    Future<void> refresh() async {
      ref
        ..invalidate(staffMeProvider)
        ..invalidate(schoolModeOverviewProvider)
        ..invalidate(leaderStaffListProvider)
        ..invalidate(studentsSummaryProvider)
        ..invalidate(paymentSummaryProvider)
        ..invalidate(leaderRemindersProvider);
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
      if (can(LeaderPermission.studentsView))
        ManageTile(
          key: const Key('manage.tile.students'),
          icon: GIcons.student,
          hue: GHue.sky,
          title: "O'quvchilar",
          subtitle: students == null ? 'Qidiruv va karta' : studentsTileText(students),
          onTap: () => context.push(AppRoutes.leaderStudents),
        ),
      if (can(LeaderPermission.timetableManage))
        ManageTile(
          key: const Key('manage.tile.timetable'),
          icon: GIcons.calendarDots,
          hue: GHue.orange,
          title: 'Dars jadvali',
          subtitle: "Hafta va o'rinbosarlar",
          onTap: () => context.push(AppRoutes.leaderTimetable),
        ),
      if (can(LeaderPermission.paymentsView))
        ManageTile(
          key: const Key('manage.tile.payments'),
          icon: GIcons.coins,
          hue: GHue.green,
          title: "To'lovlar",
          subtitle: openChecks == null ? "So'rovlar va tushum" : paymentsTileText(openChecks),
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
      if (can(LeaderPermission.remindersManage))
        ManageTile(
          key: const Key('manage.tile.reminders'),
          icon: GIcons.bell,
          hue: GHue.rose,
          title: 'Eslatmalar',
          subtitle: reminders == null ? 'Kelgusi xabarlar' : remindersTileText(reminders.total),
          onTap: () => context.push(AppRoutes.leaderReminders),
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
            onExceptions: () => context.push(AppRoutes.leaderExceptions),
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
        GNote(
          key: const Key('manage.panelOnly'),
          kind: GNoteKind.plain,
          icon: GIcons.laptop,
          text: can(LeaderPermission.timetableManage)
              ? 'Import va sozlamalar — Maktab panelida.'
              : 'Jadval, import va sozlamalar — Maktab panelida.',
        ),
      ],
    );
  }
}
