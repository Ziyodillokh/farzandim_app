// O'quvchi kartasi (TZ U59, dizayn D15) — sinf ichidan (D05, sinf o'quvchilari) yoki qidiruvdan ochiladi, faqat
// ko'rish: sinf va o'quvchi kodi («9-A · P-0912»), bugungi kirish («Kirish · 08:41 · karta», «Kartasiz · 08:41,
// navbatchi» yoki «Bugun kirmagan»), karta holati va vasiylar (bir bosishda qo'ng'iroq; Parvoz Parents ilovasidagisi —
// «ilovada»). «Kartani bloklash» — sabab bir bosishda (Yo'qoldi / Singan / Boshqa) → PIN / barmoq izi; karta kioskda
// darhol rad etiladi, yangi karta — Maktab panelida. Ilovadagi vasiy bo'lsa — server unga push yuboradi (SMS yo'q),
// oynada «Ota-onaga xabar ketadi · ilova orqali». Direktor davomat belgilamaydi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show StudentAvatar, StudentRow, WordSafeText, showClassMessage, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart' show studentListProvider;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_students_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart'
    show classLabel, dot, phoneText, relationTitle;
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderStudentPage extends ConsumerStatefulWidget {
  const LeaderStudentPage({required this.studentId, super.key, this.classId});

  final String studentId;

  /// Sinf ichidan ochilgan bo'lsa — orqada sahifa bo'lmasa o'sha sinfga, aks holda qidiruvga qaytadi.
  final String? classId;

  @override
  ConsumerState<LeaderStudentPage> createState() => _LeaderStudentPageState();
}

class _LeaderStudentPageState extends ConsumerState<LeaderStudentPage> {
  final _key = ActionKey<({String cardId, CardBlockChoice choice})>();
  bool _blocking = false;
  bool _blocked = false;
  String? _error;

  Future<void> _reload() async {
    ref.invalidate(leaderStudentProvider(widget.studentId));
    try {
      await ref.read(leaderStudentProvider(widget.studentId).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _block(LeaderStudent student, StudentCardInfo card) async {
    final choice = await showGSheet<CardBlockChoice>(
      context,
      builder: (_) => _BlockSheet(
        studentName: student.fullName,
        className: student.className,
        notifiesParent: student.hasGuardianInApp,
      ),
    );
    if (choice == null || !mounted) return;
    setState(() {
      _blocking = true;
      _blocked = false;
      _error = null;
    });
    try {
      await ref
          .read(leaderStudentsRepositoryProvider)
          .blockCard(card.id, choice, submissionKey: _key.keyFor((cardId: card.id, choice: choice)));
      _key.clear();
      ref
        ..invalidate(leaderStudentProvider(widget.studentId))
        // Ro'yxatlardagi «karta yo'q» belgisi yangilansin.
        ..invalidate(studentListProvider);
      if (mounted) setState(() => _blocked = true);
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi.
    } on ApiFailure catch (failure) {
      _key.settle(failure);
      if (failure case RequestFailure(statusCode: 404)) ref.invalidate(leaderStudentProvider(widget.studentId));
      if (mounted) setState(() => _error = blockFailureText(failure));
    } finally {
      if (mounted) setState(() => _blocking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canBlock = LeaderPermission.canBlockCards(ref.watch(staffMeProvider).valueOrNull);
    return ManageScaffold(
      title: "O'quvchi",
      fallback: switch (widget.classId) {
        final classId? => AppRoutes.leaderClass(classId),
        null => AppRoutes.leaderStudents,
      },
      onRefresh: _reload,
      children: leaderStateChildren(
        value: ref.watch(leaderStudentProvider(widget.studentId)),
        keyPrefix: 'student',
        onRetry: _reload,
        content: (student) => _content(student, canBlock: canBlock),
      ),
    );
  }

  List<Widget> _content(LeaderStudent student, {required bool canBlock}) {
    final active = student.activeCard;
    final error = _error;
    return [
      _Header(student: student),
      GSection(
        title: 'Bugun',
        child: GList(
          children: [
            GListItem(
              key: const Key('student.entry'),
              leading: GTile(
                icon: GIcons.signIn,
                hue: student.entryToday == null ? GHue.rose : GHue.green,
                size: 40,
              ),
              title: entryTodayText(student.entryToday),
            ),
          ],
        ),
      ),
      GSection(
        title: student.cards.length > 1 ? 'Kartalar' : 'Karta',
        child: student.cards.isEmpty
            ? const GNote(
                key: Key('student.noCard'),
                kind: GNoteKind.plain,
                icon: GIcons.lockSimple,
                text: 'Karta berilmagan — Maktab panelida beriladi.',
              )
            : GList(children: [for (final card in student.cards) _CardRow(card: card)]),
      ),
      if (_blocked)
        const GNote(
          key: Key('student.blocked'),
          kind: GNoteKind.ok,
          icon: GIcons.checkCircle,
          text: 'Karta bloklandi — kiosk uni rad etadi. Yangi karta Maktab panelida (bosmaxona fayliga tushadi).',
        ),
      if (error != null) GNote(key: const Key('student.error'), kind: GNoteKind.warn, text: error),
      if (canBlock && active != null)
        GButton(
          key: const Key('student.block'),
          label: 'Kartani bloklash',
          icon: GIcons.prohibit,
          kind: GButtonKind.sos,
          loading: _blocking,
          onPressed: _blocking ? null : () => _block(student, active),
        ),
      GSection(
        title: 'Vasiylar',
        child: student.guardians.isEmpty
            ? const GNote(key: Key('student.noGuardians'), kind: GNoteKind.plain, text: "Vasiy qo'shilmagan.")
            : GList(children: [for (final guardian in student.guardians) _GuardianRow(guardian: guardian)]),
      ),
    ];
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.student});

  final LeaderStudent student;

  @override
  Widget build(BuildContext context) {
    final place = studentPlaceLine(student.className, student.studentCode);
    return GGlass(
      key: const Key('student.header'),
      kind: GGlassKind.feat,
      child: Row(
        children: [
          StudentAvatar(studentId: student.id, name: student.fullName),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Egasi qoidasi: ism bir qatorda, katta shriftda — ikki qatorgacha.
                WordSafeText(
                  student.fullName,
                  key: const Key('student.name'),
                  style: GText.h3,
                  maxLines: usesLargeText(context) ? 2 : 1,
                ),
                if (place.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(place, key: const Key('student.place'), style: GText.caption),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CardRow extends StatelessWidget {
  const _CardRow({required this.card});

  final StudentCardInfo card;

  @override
  Widget build(BuildContext context) {
    final blockedText = card.isActive ? '' : cardBlockedText(card);
    final large = usesLargeText(context);
    final status = GChip(label: cardStatusTitle(card.status), kind: cardStatusKind(card.status));
    return MergeSemantics(
      child: ConstrainedBox(
        key: Key('student.card.${card.id}'),
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              GTile(icon: GIcons.scan, hue: card.isActive ? GHue.green : GHue.rose, size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Karta raqami bitta qatorda: sig'masa — kichrayadi, raqam o'rtasidan bo'linmaydi.
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerStart,
                      child: Text(cardNumberText(card.number), maxLines: 1, style: GText.itemTitle),
                    ),
                    if (blockedText.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(blockedText, style: GText.caption),
                    ],
                    if (large) ...[const SizedBox(height: 6), status],
                  ],
                ),
              ),
              if (!large) ...[const SizedBox(width: 12), status],
            ],
          ),
        ),
      ),
    );
  }
}

class _GuardianRow extends ConsumerWidget {
  const _GuardianRow({required this.guardian});

  final StudentGuardian guardian;

  Future<void> _call(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    if (!await ref.read(phoneDialerProvider)(guardian.phone)) {
      showClassMessage(messenger, "Qo'ng'iroqni boshlab bo'lmadi. Raqam: ${phoneText(guardian.phone)}");
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final relation = relationTitle(guardian.relation);
    final name = guardian.fullName.trim().isEmpty ? relation : guardian.fullName;
    return StudentRow(
      key: Key('student.guardian.${guardian.id}'),
      studentId: guardian.id,
      name: name,
      subtitle: [
        if (relation.isNotEmpty && name != relation) relation,
        phoneText(guardian.phone),
        if (guardian.inApp) 'ilovada',
      ].join(dot),
      status: guardian.phone.isEmpty
          ? null
          : GIconButton(
              key: Key('student.call.${guardian.id}'),
              icon: GIcons.phone,
              label: "$name — qo'ng'iroq",
              onPressed: () => _call(context, ref),
            ),
    );
  }
}

/// Bloklash sababi (bir bosishda) va oqibati; «Bloklash» — sabab tanlangach.
class _BlockSheet extends StatefulWidget {
  const _BlockSheet({required this.studentName, required this.className, required this.notifiesParent});

  final String studentName;
  final String? className;

  /// Ilovadagi vasiy bor — server unga push yuboradi.
  final bool notifiesParent;

  @override
  State<_BlockSheet> createState() => _BlockSheetState();
}

class _BlockSheetState extends State<_BlockSheet> {
  CardBlockChoice? _choice;

  @override
  Widget build(BuildContext context) {
    final className = widget.className;
    final choice = _choice;
    return Column(
      key: const Key('block.sheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ManageSheetHeader(
          title: 'Kartani bloklash',
          subtitle: className == null || className.isEmpty
              ? widget.studentName
              : '${widget.studentName}$dot${classLabel(className)}',
        ),
        const SizedBox(height: 14),
        for (final (index, option) in CardBlockChoice.values.indexed) ...[
          if (index > 0) const SizedBox(height: 8),
          GOption(
            key: Key('block.choice.${option.name}'),
            label: blockChoiceTitle(option),
            selected: _choice == option,
            onTap: () => setState(() => _choice = option),
          ),
        ],
        const SizedBox(height: 12),
        const GNote(
          kind: GNoteKind.plain,
          icon: GIcons.prohibit,
          text: 'Karta darhol ishlamaydi — kiosk rad etadi. Yangi karta — Maktab panelida.',
        ),
        if (widget.notifiesParent) ...[
          const SizedBox(height: 8),
          const GNote(
            key: Key('block.parentNote'),
            kind: GNoteKind.plain,
            icon: GIcons.bell,
            text: blockParentNote,
          ),
        ],
        const SizedBox(height: 16),
        GButton(
          key: const Key('block.confirm'),
          label: 'Bloklash',
          icon: GIcons.prohibit,
          kind: GButtonKind.sos,
          onPressed: choice == null ? null : () => Navigator.of(context).pop(choice),
        ),
        const SizedBox(height: 10),
        GButton(
          key: const Key('block.cancel'),
          label: 'Bekor qilish',
          kind: GButtonKind.ghost,
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}
