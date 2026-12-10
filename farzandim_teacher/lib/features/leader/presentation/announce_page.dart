// Yangi e'lon (TZ U56, dizayn D08, D09): kimga (butun maktab, sinflar yoki xodimlar), o'quvchilarga ham, sarlavha va
// matn, «Shoshilinch» (faqat direktor). «Yuborish» → tasdiq varag'i (kimga, qachon) → PIN / barmoq izi (TZ U62,
// `app/step_up_prompt.dart`) → server. Qachon ketishini server hal qiladi: vasiylarga — birinchi tanaffusda (dars
// bo'lmasa — darhol), xodimlarga — lentada darhol, push dars tugagach; «Shoshilinch» — darhol.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/leader_messages_providers.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart' show isDirectorRole;
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel;
import 'package:farzandim_teacher/features/leader/presentation/widgets/announce_confirm_sheet.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/announce_parts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class AnnouncePage extends ConsumerStatefulWidget {
  const AnnouncePage({super.key});

  @override
  ConsumerState<AnnouncePage> createState() => _AnnouncePageState();
}

class _AnnouncePageState extends ConsumerState<AnnouncePage> {
  final _title = TextEditingController();
  final _body = TextEditingController();
  AnnouncementTarget _target = AnnouncementTarget.school;
  Set<String> _classIds = const {};
  bool _includeStudents = false;
  bool _urgent = false;
  bool _sending = false;

  /// Birinchi «Yuborish» dan keyin — bo'sh maydonlar belgilanadi.
  bool _showErrors = false;
  String? _sendError;

  /// Shu qoralama uchun `Idempotency-Key`: javobi kelmagan e'lon qayta yuborilsa, server ikkinchisini yubormaydi.
  /// Qoralama o'zgarsa yoki server qat'iy xato qaytarsa (kalit bo'yicha saqlanadi) — yangisi.
  ({AnnouncementDraft draft, String key})? _submission;

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  String? get _titleError => _showErrors && _title.text.trim().isEmpty ? 'Sarlavhani yozing' : null;

  String? get _bodyError => _showErrors && _body.text.trim().isEmpty ? 'Matnni yozing' : null;

  bool get _classesMissing => _target == AnnouncementTarget.classes && _classIds.isEmpty;

  bool get _valid => _title.text.trim().isNotEmpty && _body.text.trim().isNotEmpty && !_classesMissing;

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderMessages);

  void _setTarget(AnnouncementTarget target) => setState(() {
    _target = target;
    _sendError = null;
  });

  void _toggleClass(String classId) => setState(() {
    _classIds = _classIds.contains(classId) ? ({..._classIds}..remove(classId)) : {..._classIds, classId};
    _sendError = null;
  });

  AnnouncementDraft _draft({required bool canUrgent}) => AnnouncementDraft(
    target: _target,
    classIds: _target == AnnouncementTarget.classes ? (_classIds.toList()..sort()) : const [],
    includeStudents: _target.toGuardians && _includeStudents,
    title: _title.text.trim(),
    body: _body.text.trim(),
    urgent: canUrgent && _urgent,
  );

  /// Tekshiruv → tasdiq varag'i (D09) → yuborish.
  Future<void> _review({required bool canUrgent, required Map<String, String> classNames}) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _showErrors = true;
      _sendError = null;
    });
    if (!_valid) return;
    final draft = _draft(canUrgent: canUrgent);
    final names = [for (final id in draft.classIds) classNames[id] ?? id];
    final confirmed = await showGSheet<bool>(
      context,
      builder: (context) => AnnounceConfirmSheet(draft: draft, classNames: names),
    );
    if (confirmed != true || !mounted) return;
    await _send(draft, _submissionKeyFor(draft));
  }

  /// O'zgarmagan qoralama — o'sha kalit (tarmoq xatosidan keyin ham), boshqasi — yangi kalit.
  String _submissionKeyFor(AnnouncementDraft draft) {
    final current = _submission;
    if (current != null && current.draft == draft) return current.key;
    final key = LeaderMessagesRepository.newSubmissionKey();
    _submission = (draft: draft, key: key);
    return key;
  }

  Future<void> _send(AnnouncementDraft draft, String submissionKey) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _sending = true);
    try {
      final sent = await ref.read(leaderMessagesRepositoryProvider).send(draft, submissionKey: submissionKey);
      ref.invalidate(announcementListProvider);
      messenger.showSnackBar(SnackBar(content: Text(sentText(sent.announcement, DateTime.now()))));
      if (mounted) _close();
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi; forma va kalit o'z holicha qoladi.
    } on ApiFailure catch (failure) {
      if (needsNewSubmissionKey(failure)) _submission = null;
      // E'lon ketgan bo'lishi mumkin — rahbar orqaga qaytsa, ro'yxat yangisi bilan.
      if (announcementOutcomeUnknown(failure)) ref.invalidate(announcementListProvider);
      if (mounted) setState(() => _sendError = sendFailureText(failure, failureText));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canUrgent = isDirectorRole(ref.watch(staffMeProvider).valueOrNull?.role);
    // Sinflar ro'yxati — maktab holatidan (har doim bor; bugungi davomat dam olish kuni bo'sh bo'ladi).
    final classes = _target == AnnouncementTarget.classes ? ref.watch(schoolModeOverviewProvider) : null;
    final classNames = {for (final c in classes?.valueOrNull?.classes ?? const <ModeClass>[]) c.classId: c.className};
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        top: GTopBar(
          title: "Yangi e'lon",
          leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
        ),
        // Yuborish xatosi tugma ustida — varaq yopilgach forma qayerda turgan bo'lsa ham ko'rinadi.
        dock: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_sendError != null) ...[
              GNote(key: const Key('announce.error'), kind: GNoteKind.warn, text: _sendError!),
              const SizedBox(height: 10),
            ],
            GButton(
              key: const Key('announce.send'),
              label: 'Yuborish',
              icon: GIcons.paperPlaneRight,
              loading: _sending,
              onPressed: _sending ? null : () => _review(canUrgent: canUrgent, classNames: classNames),
            ),
          ],
        ),
        children: [
          GSection(
            title: 'Kimga',
            child: Column(
              children: [
                for (final (index, target) in AnnouncementTarget.values.indexed) ...[
                  if (index > 0) const SizedBox(height: 8),
                  GOption(
                    key: Key('announce.target.${target.name}'),
                    label: targetTitle(target),
                    subtitle: targetSubtitle(target),
                    selected: _target == target,
                    onTap: _sending ? null : () => _setTarget(target),
                  ),
                ],
              ],
            ),
          ),
          if (classes != null) _classPicker(classes),
          if (_target.toGuardians)
            AnnounceSwitchRow(
              key: const Key('announce.students'),
              icon: GIcons.student,
              title: "O'quvchilarga ham",
              subtitle: "O'quvchilarning o'z ilovasida ham ko'rinadi",
              value: _includeStudents,
              onChanged: _sending ? null : (value) => setState(() => _includeStudents = value),
            ),
          GTextField(
            key: const Key('announce.title'),
            label: 'Sarlavha',
            hint: 'Masalan: Qisqartirilgan kun',
            controller: _title,
            maxLength: announcementTitleMax,
            enabled: !_sending,
            error: _titleError,
            textCapitalization: TextCapitalization.sentences,
            onChanged: (_) => setState(() => _sendError = null),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              GTextField(
                key: const Key('announce.body'),
                label: 'Matn',
                hint: "E'lon matni",
                controller: _body,
                multiline: true,
                maxLength: announcementBodyMax,
                enabled: !_sending,
                error: _bodyError,
                textCapitalization: TextCapitalization.sentences,
                onChanged: (_) => setState(() => _sendError = null),
              ),
              const SizedBox(height: 6),
              Text(
                '${_body.text.length}\u00A0/\u00A0$announcementBodyMax',
                key: const Key('announce.counter'),
                style: GText.meta,
              ),
            ],
          ),
          GSection(
            title: 'Qachon',
            child: GNote(
              key: const Key('announce.when'),
              icon: GIcons.clock,
              text: whenExplanation(_target, urgent: canUrgent && _urgent),
            ),
          ),
          if (canUrgent)
            AnnounceSwitchRow(
              key: const Key('announce.urgent'),
              icon: GIcons.siren,
              hue: GHue.rose,
              title: 'Shoshilinch',
              subtitle: 'Darhol, sokin soatda ham boradi · jurnalga yoziladi',
              value: _urgent,
              onChanged: _sending ? null : (value) => setState(() => _urgent = value),
            ),
        ],
      ),
    );
  }

  Widget _classPicker(AsyncValue<SchoolModeOverview> classes) {
    final data = classes.valueOrNull;
    final error = classes.hasError && !classes.isLoading ? classes.error : null;
    final title = _classIds.isEmpty ? 'Sinflar' : 'Sinflar\u00A0·\u00A0${_classIds.length}\u00A0ta';
    final Widget child;
    if (data != null && data.classes.isEmpty) {
      child = const GNote(
        key: Key('announce.classes.none'),
        icon: GIcons.usersThree,
        text: "Maktabda sinf yo'q. Butun maktabga yuborishingiz mumkin.",
      );
    } else if (data != null) {
      final rows = [...data.classes]..sort((a, b) => compareClassNames(a.className, b.className));
      child = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final row in rows)
                AnnounceClassChip(
                  key: Key('announce.class.${row.classId}'),
                  label: classLabel(row.className),
                  selected: _classIds.contains(row.classId),
                  onTap: _sending ? null : () => _toggleClass(row.classId),
                ),
            ],
          ),
          if (_showErrors && _classesMissing) ...[
            const SizedBox(height: 8),
            Text('Kamida bitta sinfni tanlang', key: const Key('announce.classes.required'), style: GText.error),
          ],
        ],
      );
    } else if (error != null) {
      child = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          GNote(
            key: const Key('announce.classes.error'),
            kind: GNoteKind.warn,
            text: error is ApiFailure ? failureText(error) : "Sinflar ro'yxatini yuklab bo'lmadi.",
          ),
          const SizedBox(height: 8),
          GButton(
            label: 'Qayta urinish',
            kind: GButtonKind.ghost,
            onPressed: () => ref.invalidate(schoolModeOverviewProvider),
          ),
        ],
      );
    } else {
      child = const LeaderLoading();
    }
    return GSection(key: const Key('announce.classes'), title: title, child: child);
  }
}
