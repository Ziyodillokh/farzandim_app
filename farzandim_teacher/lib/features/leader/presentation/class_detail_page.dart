// Rahbar: sinf ichida (TZ U54, dizayn D05) — bugun kim yo'q va nima uchun (kelmagan, sababli, erta ketgan,
// belgilanmagan), vasiyga bir bosishda qo'ng'iroq. Direktor belgilamaydi — faqat ko'radi va bog'lanadi (belgilashni sinf
// rahbari yoki admin qiladi). Qator — o'quvchi kartasiga (D15); «O'quvchilar» — butun sinf ro'yxati (kelganlar ham:
// kartasi yo'qolgan o'quvchi odatda kelgan bo'ladi). Menyu ustida to'liq ekran; xabarlar shu sahifaning o'z
// Scaffold'ida. Kelmaganda — oilaga xabar qachon yetgani yoki «ilovasiz oila»; «Kechikdi» — kelgan vaqti bilan.
// «Ustoz kafolati»: sinf rahbari ismi va yo'qlama vaqti yo'q (xavfsizlik auditi H4).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show AttendanceRing, StudentRow, WordSafeText, showClassMessage, studentNameStyle, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart' show staffMeProvider;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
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
    final title = classLabel(day.valueOrNull?.className ?? listedName ?? 'Sinf');
    final canList = leaderCan(ref.watch(staffMeProvider).valueOrNull, LeaderPermission.studentsView);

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
          content: (data) => _content(data, canList: canList),
        ),
      ),
    );
  }

  List<Widget> _content(LeaderClassDay day, {required bool canList}) {
    final roster = canList ? _RosterEntry(classId: day.classId, total: day.counts.total) : null;
    if (!day.schoolDay) {
      return [
        const GNote(
          key: Key('class.dayOff'),
          kind: GNoteKind.plain,
          icon: GIcons.calendarBlank,
          text: "Bugun bu sinfda dars yo'q — dam olish yoki bayram kuni.",
        ),
        ?roster,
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
      ?roster,
      if (day.missing.isEmpty)
        const GNote(
          key: Key('class.allHere'),
          kind: GNoteKind.ok,
          icon: GIcons.checkCircle,
          text: "Bugun hamma maktabda — kelmagan o'quvchi yo'q.",
        ),
      if (absent.isNotEmpty)
        _MissingSection(keyName: 'absent', title: 'Kelmadi', classId: day.classId, students: absent),
      if (day.late.isNotEmpty) _LateSection(classId: day.classId, students: day.late),
      if (leftEarly.isNotEmpty)
        _MissingSection(keyName: 'leftEarly', title: 'Erta ketdi', classId: day.classId, students: leftEarly),
      if (pending.isNotEmpty)
        _MissingSection(keyName: 'pending', title: 'Belgilanmagan', classId: day.classId, students: pending),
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

/// Butun sinf ro'yxati (D05 → «O'quvchilar»): har o'quvchining kartasi shu yerdan ochiladi.
class _RosterEntry extends StatelessWidget {
  const _RosterEntry({required this.classId, required this.total});

  final String classId;
  final int total;

  @override
  Widget build(BuildContext context) {
    final subtitle = total > 0 ? "${countOf(total, "o'quvchi")}${dot}karta holati" : "Ro'yxat va karta holati";
    return GPressable(
      key: const Key('class.roster'),
      semanticLabel: "O'quvchilar, $subtitle",
      pressedScale: .985,
      onTap: () => context.push(AppRoutes.leaderClassStudents(classId)),
      child: GGlass(
        child: Row(
          children: [
            const GTile(icon: GIcons.users, size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text("O'quvchilar", style: GText.itemTitle),
                  const SizedBox(height: 2),
                  Text(subtitle, key: const Key('class.roster.subtitle'), style: GText.caption),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const GIcon(GIcons.caretRight, size: 18, color: GColors.chevron, secondaryOpacity: 0),
          ],
        ),
      ),
    );
  }
}

class _MissingSection extends StatelessWidget {
  const _MissingSection({required this.keyName, required this.title, required this.classId, required this.students});

  final String keyName;
  final String title;
  final String classId;
  final List<MissingStudent> students;

  @override
  Widget build(BuildContext context) => GSection(
    key: Key('class.section.$keyName'),
    title: '$title · ${students.length}',
    child: GList(
      children: [for (final student in students) _MissingRow(classId: classId, student: student)],
    ),
  );
}

/// Qator — o'quvchi kartasiga (D15: karta holati, vasiylar, kartani bloklash).
class _MissingRow extends StatelessWidget {
  const _MissingRow({required this.classId, required this.student});

  final String classId;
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
      name: studentTitle(student),
      subtitle: missingSubtitle(student),
      // «Sababsiz · ota-onaga xabar ketdi · 08:45» — vaqt kesilmasin: so'z chegarasida keyingi qatorga.
      subtitleLines: usesLargeText(context) ? 3 : 2,
      status: status,
      semanticHint: "O'quvchi kartasini ochish",
      onTap: () => context.push(AppRoutes.leaderStudent(classId, student.studentId)),
    );
  }
}

/// «Kechikdi · 1» (D05): kechikib kelganlar va kelgan vaqti. Qator — o'quvchi kartasiga.
class _LateSection extends StatelessWidget {
  const _LateSection({required this.classId, required this.students});

  final String classId;
  final List<LateStudent> students;

  @override
  Widget build(BuildContext context) => GSection(
    key: const Key('class.section.late'),
    title: 'Kechikdi · ${students.length}',
    child: GList(
      children: [
        for (final student in students)
          StudentRow(
            key: Key('class.late.${student.studentId}'),
            studentId: student.studentId,
            name: nameText(student.name),
            subtitle: lateSubtitle(student.inAt),
            semanticHint: "O'quvchi kartasini ochish",
            onTap: () => context.push(AppRoutes.leaderStudent(classId, student.studentId)),
          ),
      ],
    ),
  );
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
    label: "${studentTitle(student)} vasiysiga qo'ng'iroq",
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
      WordSafeText(studentTitle(student), style: GText.caption, maxLines: 2),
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

/// Vasiy qatori: ism so'z o'rtasidan uzilmaydi; raqam doim alohida qatorda, kesilmaydi va bo'linmaydi (tor ekranda
/// kichrayadi). Ismi yozilmagan vasiy — sarlavhada qarindoshligi.
class _GuardianRow extends StatelessWidget {
  const _GuardianRow({required this.guardian, required this.onTap, super.key});

  final GuardianContact guardian;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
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
                      WordSafeText(guardianTitle(guardian), style: studentNameStyle, maxLines: large ? 2 : 1),
                      const SizedBox(height: 2),
                      if (guardian.name.isNotEmpty)
                        Text(
                          relationTitle(guardian.relation),
                          key: const Key('class.guardian.relation'),
                          style: GText.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: Text(
                          phoneText(guardian.phone),
                          key: const Key('class.guardian.phone'),
                          style: GText.caption,
                          maxLines: 1,
                          softWrap: false,
                        ),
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
