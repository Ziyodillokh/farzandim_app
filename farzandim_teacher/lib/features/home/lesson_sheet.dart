// «Dars varag'i» (dizayn E07): «Bugun» dagi darsni bosganda — dars haqida qisqacha (vaqt, xona, sinfda kim bor) va
// shu darsdan qilinadigan ishlar: 1-dars yo'qlamasi (ochiq bo'lsa), uy ishi berish (sinf va fan tayyor), sinf ro'yxati.
// Sinf rahbariga — sinfning bugungi erta ketishlari. Qo'shimcha ma'lumot kelmasa (ruxsat yo'q, tarmoq) — o'sha qism
// ko'rsatilmaydi, varaq baribir ochiladi: asosiysi — dars va undan qilinadigan ishlar.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/text/person_name.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/data/early_exit_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// «7 daqiqadan keyin» shu chegaragacha; undan uzoq bo'lsa — boshlanish vaqti («10:20 da»).
const _soonMinutes = 60;

Future<void> showLessonSheet(BuildContext context, TodayLesson lesson) =>
    showGSheet<void>(context, builder: (context) => LessonSheet(lesson: lesson));

/// Sinf rahbari ko'radigan bugungi erta ketishlar (hamma sinflari; varaq o'z sinfini ajratib oladi).
final AutoDisposeFutureProvider<List<EarlyExit>> _earlyExitsTodayProvider = FutureProvider.autoDispose<List<EarlyExit>>(
  (ref) => ref.watch(earlyExitRepositoryProvider).today(),
);

class LessonSheet extends ConsumerWidget {
  const LessonSheet({required this.lesson, super.key});

  final TodayLesson lesson;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final classes = ref.watch(teacherClassesProvider).valueOrNull;
    final teacherClass = classes?.byId(lesson.classId);
    final canViewDay = teacherClass != null && classes!.canViewAttendance;
    final day = canViewDay ? ref.watch(classDayControllerProvider(lesson.classId)).valueOrNull : null;
    final rollCall = _openRollCall(ref.watch(rollCallBoardProvider).valueOrNull);
    final canAssign =
        ref.watch(teachingLoadProvider).valueOrNull?.assignable.any((item) => item.classId == lesson.classId) ?? false;
    final seesExits = teacherClass != null && classes!.canDecideEarlyExits(teacherClass);
    final exits = seesExits ? _exitsOfClass(ref.watch(_earlyExitsTodayProvider).valueOrNull) : const <EarlyExit>[];
    final now = ref.watch(attendanceClockProvider)();
    final counts = day?.counts;
    final total = counts?.total ?? 0;
    // O'rinbosarlik darsi boshqa sinfda bo'lsa — uning varag'i o'qituvchiga yopiq.
    final showsClassPage = !lesson.substitute || teacherClass != null;
    final actions = <Widget>[
      if (canAssign)
        _ActionTile(
          key: const Key('lessonSheet.homework'),
          icon: GIcons.clipboardText,
          hue: GHue.teal,
          title: 'Uy ishi berish',
          subtitle: 'Sinf va fan tayyor',
          onTap: () => _push(context, AppRoutes.newHomeworkFor(classId: lesson.classId, lessonSubject: lesson.subject)),
        ),
      if (showsClassPage)
        _ActionTile(
          key: const Key('lessonSheet.classPage'),
          icon: GIcons.users,
          title: "Ro'yxat",
          subtitle: total > 0 ? "$total o'quvchi" : "Sinf varag'i",
          onTap: () => _go(context, AppRoutes.classPage(lesson.classId)),
        ),
    ];

    return Column(
      key: const Key('lessonSheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Heading(lesson: lesson, kicker: lessonKicker(lesson, now)),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            GChip(icon: GIcons.clock, label: '${lesson.start}⁠–⁠${lesson.end}'),
            if (lesson.room case final room?) GChip(icon: GIcons.mapPin, label: room),
            if (lesson.substitute)
              const GChip(
                key: Key('lessonSheet.substitute'),
                icon: GIcons.userSwitch,
                kind: GChipKind.warn,
                label: "O'rinbosar",
              ),
            if (counts != null && total > 0)
              GChip(
                key: const Key('lessonSheet.inside'),
                icon: GIcons.doorOpen,
                kind: GChipKind.ok,
                label: '${counts.present + counts.late}/$total ichkarida',
              ),
          ],
        ),
        const SizedBox(height: 18),
        if (rollCall != null) ...[
          _RollCallTile(rollCall: rollCall, now: now, onTap: () => _go(context, AppRoutes.rollCall(lesson.classId))),
          const SizedBox(height: 10),
        ],
        if (actions.isNotEmpty)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, action) in actions.indexed) ...[
                  if (index > 0) const SizedBox(width: 10),
                  Expanded(child: action),
                ],
              ],
            ),
          ),
        for (final exit in exits) ...[const SizedBox(height: 10), _ExitRow(exit: exit)],
      ],
    );
  }

  /// Shu darsning 1-dars yo'qlamasi hali ochiq bo'lsa (o'rinbosar ham oladi — server ro'yxati bo'yicha).
  RollCall? _openRollCall(RollCallBoard? board) {
    for (final item in board?.open ?? const <RollCall>[]) {
      if (item.classId == lesson.classId && item.periodNo == lesson.periodNo) return item;
    }
    return null;
  }

  /// Rad etilmaganlari, ketish vaqti bo'yicha.
  List<EarlyExit> _exitsOfClass(List<EarlyExit>? all) =>
      (all ?? const <EarlyExit>[])
          .where((exit) => exit.classId == lesson.classId && exit.status != EarlyExitStatus.rejected)
          .toList()
        ..sort((a, b) => a.time.compareTo(b.time));

  /// Varaq yopiladi, keyin o'tiladi (varaq konteksti yopilgandan keyin ishlatilmaydi).
  void _go(BuildContext context, String location) {
    final router = GoRouter.of(context);
    Navigator.of(context).pop();
    router.go(location);
  }

  /// «Bugun» ustida ochiladi — orqaga bosilsa yana «Bugun».
  void _push(BuildContext context, String location) {
    final router = GoRouter.of(context);
    Navigator.of(context).pop();
    unawaited(router.push<void>(location));
  }
}

/// «3-DARS · HOZIR», «3-DARS · 7 DAQIQADAN KEYIN», «5-DARS · 12:40 DA», «1-DARS · O'TDI».
String lessonKicker(TodayLesson lesson, DateTime now) {
  final when = switch (lesson.state) {
    LessonState.now => 'hozir',
    LessonState.done => "o'tdi",
    LessonState.next || LessonState.later => _startsIn(lesson.start, now),
  };
  return '${lesson.periodNo}-dars · $when'.toUpperCase();
}

final _hhmm = RegExp(r'^\d{1,2}:\d{2}$');

String _startsIn(String start, DateTime now) {
  if (!_hhmm.hasMatch(start)) return 'keyinroq';
  final minutes = minutesLeftUntil(start, now);
  if (minutes <= 0) return 'hozir';
  return minutes < _soonMinutes ? '$minutes daqiqadan keyin' : '$start da';
}

class _Heading extends StatelessWidget {
  const _Heading({required this.lesson, required this.kicker});

  final TodayLesson lesson;
  final String kicker;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      const GTile(icon: GIcons.bookOpenText, size: 52),
      const SizedBox(width: 14),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              kicker,
              key: const Key('lessonSheet.kicker'),
              style: GText.label.copyWith(color: GColors.link),
              // «12 DAQIQADAN KEYIN» katta shriftda ikkinchi qatorga o'tadi — kesilmaydi.
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 4),
            Text(
              '${lesson.className} · ${timetableSubjectLabel(lesson.subject)}',
              key: const Key('lessonSheet.title'),
              style: GText.h2,
              // Uzun fan nomi («Chaqiruvgacha tayyorgarlik») ham katta shriftda to'liq ko'rinadi.
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    ],
  );
}

class _RollCallTile extends StatelessWidget {
  const _RollCallTile({required this.rollCall, required this.now, required this.onTap});

  final RollCall rollCall;
  final DateTime now;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final left = rollCall.minutesLeft(now);
    final hint = left > 0
        ? "$left daqiqa qoldi · ${rollCall.students.length} o'quvchi"
        : 'Vaqti tugayapti — tasdiqlang';
    return GPressable(
      key: const Key('lessonSheet.rollCall'),
      semanticLabel: "Yo'qlama: $hint",
      onTap: onTap,
      child: GGlass(
        kind: GGlassKind.feat,
        glowHue: GHue.green,
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        child: Row(
          children: [
            const GTile(icon: GIcons.listChecks, hue: GHue.green),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text("Yo'qlama", style: GText.itemTitle),
                  const SizedBox(height: 2),
                  Text(hint, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
                ],
              ),
            ),
            const GIcon(GIcons.caretRight, size: 18, color: GColors.textMuted),
          ],
        ),
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    super.key,
    this.hue = GHue.blue,
  });

  final GIconData icon;
  final GHue hue;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    semanticLabel: '$title: $subtitle',
    onTap: onTap,
    child: GGlass(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GTile(icon: icon, hue: hue),
          const SizedBox(height: 14),
          Text(title, style: GText.itemTitle, maxLines: 2, overflow: TextOverflow.ellipsis),
          const SizedBox(height: 2),
          Text(subtitle, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
        ],
      ),
    ),
  );
}

class _ExitRow extends StatelessWidget {
  const _ExitRow({required this.exit});

  final EarlyExit exit;

  @override
  Widget build(BuildContext context) {
    final approved = exit.status == EarlyExitStatus.approved;
    return GGlass(
      key: Key('lessonSheet.exit.${exit.id}'),
      padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
      child: Row(
        children: [
          GIcon(GIcons.personSimpleRun, size: 22, color: GHue.gold.icon),
          const SizedBox(width: 12),
          // Sig'sa — belgi matn yonida; katta shriftda matn to'liq qoladi, belgi pastga tushadi (kesilmaydi).
          Expanded(
            child: Wrap(
              spacing: 8,
              runSpacing: 6,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text('${givenName(exit.studentName)} ${exit.time} da ketadi', style: GText.itemTitle),
                GChip(
                  label: approved ? 'Tasdiqlangan' : 'Kutilmoqda',
                  kind: approved ? GChipKind.warn : GChipKind.info,
                  icon: approved ? GIcons.checkCircle : GIcons.hourglassMedium,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
