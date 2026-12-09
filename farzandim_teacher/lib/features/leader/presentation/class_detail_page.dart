// Rahbar: sinf ichida (TZ U54, dizayn D05) — bugun kim yo'q va nima uchun (kelmagan, sababli, erta ketgan,
// belgilanmagan), vasiyga bir bosishda qo'ng'iroq. Direktor belgilamaydi — faqat ko'radi va bog'lanadi (belgilashni sinf
// rahbari yoki admin qiladi). Menyu ustida to'liq ekran; xabarlar shu sahifaning o'z Scaffold'ida.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show AttendanceRing, StudentRow, WordSafeText, showClassMessage, studentNameStyle, usesLargeText;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderClassPage extends ConsumerWidget {
  const LeaderClassPage({required this.classId, super.key});

  final String classId;

  void _close(BuildContext context) => context.canPop() ? context.pop() : context.go(AppRoutes.leaderAttendance);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final day = ref.watch(leaderClassDayProvider(classId));
    // Sarlavha javobdan oldin ham: sinflar ro'yxatidagi nom.
    final listedName = ref.watch(leaderAttendanceProvider).valueOrNull?.classNames[classId];
    final title = day.valueOrNull?.className ?? listedName ?? 'Sinf';

    Future<void> refresh() async {
      ref.invalidate(leaderClassDayProvider(classId));
      try {
        await ref.read(leaderClassDayProvider(classId).future);
      } on ApiFailure {
        return;
      }
    }

    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: refresh,
        top: GTopBar(
          title: title,
          leading: GTopBar.back(label: 'Orqaga', onPressed: () => _close(context)),
        ),
        children: leaderStateChildren(
          value: day,
          keyPrefix: 'class',
          generatedAt: (data) => data.generatedAt,
          onRetry: refresh,
          content: _content,
        ),
      ),
    );
  }

  List<Widget> _content(LeaderClassDay day) {
    if (!day.schoolDay) {
      return const [
        GNote(
          key: Key('class.dayOff'),
          kind: GNoteKind.plain,
          icon: GIcons.calendarBlank,
          text: "Bugun bu sinfda dars yo'q — dam olish yoki bayram kuni.",
        ),
      ];
    }
    final absent = [
      for (final s in day.missing)
        if (s.status == AttendanceStatus.absent || s.status == AttendanceStatus.excused) s,
    ];
    final leftEarly = [
      for (final s in day.missing)
        if (s.status == AttendanceStatus.leftEarly) s,
    ];
    final pending = [
      for (final s in day.missing)
        if (s.status == null) s,
    ];
    return [
      _ClassHeader(counts: day.counts),
      if (day.missing.isEmpty)
        const GNote(
          key: Key('class.allHere'),
          kind: GNoteKind.ok,
          icon: GIcons.checkCircle,
          text: "Bugun hamma maktabda — kelmagan o'quvchi yo'q.",
        ),
      if (absent.isNotEmpty) _MissingSection(keyName: 'absent', title: 'Kelmadi', students: absent),
      if (leftEarly.isNotEmpty) _MissingSection(keyName: 'leftEarly', title: 'Erta ketdi', students: leftEarly),
      if (pending.isNotEmpty) _MissingSection(keyName: 'pending', title: 'Belgilanmagan', students: pending),
      const GNote(kind: GNoteKind.plain, text: 'Belgilashni sinf rahbari yoki admin qiladi.'),
    ];
  }
}

/// Kelganlar halqasi («25 / 29») va qisqa yig'ma.
class _ClassHeader extends StatelessWidget {
  const _ClassHeader({required this.counts});

  final DayCounts counts;

  @override
  Widget build(BuildContext context) => GGlass(
    key: const Key('class.header'),
    kind: GGlassKind.feat,
    glowHue: GHue.green,
    child: Row(
      children: [
        AttendanceRing(counts: counts, size: 76),
        const SizedBox(width: 16),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Bugun keldi', style: GText.caption),
              const SizedBox(height: 2),
              Text("${ofTotal(counts.came, counts.total)} o'quvchi", style: GText.h3),
              const SizedBox(height: 4),
              Text(countsSummary(counts), key: const Key('class.summary'), style: GText.caption),
            ],
          ),
        ),
      ],
    ),
  );
}

class _MissingSection extends StatelessWidget {
  const _MissingSection({required this.keyName, required this.title, required this.students});

  final String keyName;
  final String title;
  final List<MissingStudent> students;

  @override
  Widget build(BuildContext context) => GSection(
    key: Key('class.section.$keyName'),
    title: '$title · ${students.length}',
    child: GList(children: [for (final student in students) _MissingRow(student: student)]),
  );
}

class _MissingRow extends StatelessWidget {
  const _MissingRow({required this.student});

  final MissingStudent student;

  @override
  Widget build(BuildContext context) {
    final status = student.status == AttendanceStatus.excused
        ? const GChip(label: 'Sababli', kind: GChipKind.info, icon: GIcons.sealCheck)
        : student.callable.isEmpty
        ? null
        : _CallButton(student: student);
    return StudentRow(
      key: Key('class.student.${student.studentId}'),
      studentId: student.studentId,
      name: student.name,
      subtitle: missingSubtitle(student),
      status: status,
    );
  }
}

/// Vasiyga qo'ng'iroq: bitta raqam — darhol, bir nechta — kimga ekanini so'raydi.
class _CallButton extends ConsumerWidget {
  const _CallButton({required this.student});

  final MissingStudent student;

  Future<void> _call(BuildContext context, WidgetRef ref) async {
    final dial = ref.read(phoneDialerProvider);
    final messenger = ScaffoldMessenger.of(context);
    final guardians = student.callable;
    final guardian = guardians.length == 1
        ? guardians.single
        : await showGSheet<GuardianContact>(
            context,
            builder: (_) => _GuardiansSheet(student: student, guardians: guardians),
          );
    if (guardian == null) return;
    if (!await dial(guardian.phone)) {
      showClassMessage(messenger, "Qo'ng'iroqni boshlab bo'lmadi. Raqam: ${phoneText(guardian.phone)}");
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => GIconButton(
    key: Key('class.call.${student.studentId}'),
    icon: GIcons.phone,
    label: "${student.name} vasiysiga qo'ng'iroq",
    onPressed: () => _call(context, ref),
  );
}

class _GuardiansSheet extends StatelessWidget {
  const _GuardiansSheet({required this.student, required this.guardians});

  final MissingStudent student;
  final List<GuardianContact> guardians;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('class.guardians'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text("Kimga qo'ng'iroq qilasiz?", style: GText.h3),
      const SizedBox(height: 2),
      Text(student.name, style: GText.caption),
      const SizedBox(height: 14),
      GList(
        children: [
          for (final (index, guardian) in guardians.indexed)
            _GuardianRow(
              key: Key('class.guardian.$index'),
              guardian: guardian,
              onTap: () => Navigator.of(context).pop(guardian),
            ),
        ],
      ),
    ],
  );
}

/// Vasiy qatori: ism so'z o'rtasidan uzilmaydi; katta shriftda raqam alohida qatorda va qatorga bo'linmaydi.
class _GuardianRow extends StatelessWidget {
  const _GuardianRow({required this.guardian, required this.onTap, super.key});

  final GuardianContact guardian;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final relation = relationTitle(guardian.relation);
    final phone = phoneText(guardian.phone);
    return MergeSemantics(
      child: GPressable(
        onTap: onTap,
        pressedScale: .985,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: GSpace.minTap),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(
              children: [
                const GTile(icon: GIcons.phone, hue: GHue.green, size: 40),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      WordSafeText(guardian.name, style: studentNameStyle, maxLines: large ? 2 : 1),
                      const SizedBox(height: 2),
                      if (large) ...[
                        Text(relation, style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Text(phone, style: GText.caption, maxLines: 1, softWrap: false),
                        ),
                      ] else
                        Text(
                          relation.isEmpty ? phone : '$relation · $phone',
                          style: GText.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
