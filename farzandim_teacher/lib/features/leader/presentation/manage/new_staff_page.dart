// Yangi xodim (TZ U58, dizayn D14) — faqat direktor: ism, telefon, rol (o'qituvchi yoki sinf rahbari), sinf va fan →
// «Qo'shish» (PIN / barmoq izi) → bir martalik ulanish kodi (QR + 10 belgi, muddati serverdan). Kod yaratish javobida
// keladi — alohida so'ralmaydi (ikkinchi so'rov birinchi kodni bekor qilardi va yana PIN so'rardi).
//
// Navbatchi, admin, buxgalter — faqat Maktab panelida; psixologni faqat Parvoz operatori qo'shadi (server ham shunday).
// Sinflar ro'yxati — School Mode holatidan (har kuni keladi, sinf rahbari bor-yo'qligi bilan).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/domain/teaching_load.dart' show schoolSubjectKeys;
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart' show subjectLabel;
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart' show compareClassNames;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel, countOf, dot;
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/invite_code_panel.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

const int staffNameMax = 80;

String newStaffRoleHint(String role) => role == StaffRole.homeroom ? "+ o'z sinfi: davomat, e'lon" : "o'z darslari";

class NewStaffPage extends ConsumerStatefulWidget {
  const NewStaffPage({super.key});

  @override
  ConsumerState<NewStaffPage> createState() => _NewStaffPageState();
}

class _NewStaffPageState extends ConsumerState<NewStaffPage> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _key = ActionKey<StaffDraft>();
  String _role = StaffRole.teacher;
  List<String> _classIds = const [];
  String? _subject;
  bool _showErrors = false;
  bool _sending = false;
  String? _error;
  CreatedStaff? _created;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  bool get _teacher => _role == StaffRole.teacher;

  String? get _nameError => _showErrors && _name.text.trim().isEmpty ? 'Ism familiyani yozing' : null;

  String? get _phoneError =>
      _showErrors && uzPhone(_phone.text) == null ? 'Raqam: +998 va 9 ta raqam (masalan 90 123 45 67)' : null;

  bool get _classesMissing => _classIds.isEmpty;

  bool get _subjectMissing => _teacher && _subject == null;

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderStaff);

  void _setRole(String role) => setState(() {
    _role = role;
    _classIds = const [];
    _subject = null;
    _error = null;
  });

  /// O'qituvchi — bir nechta sinf, sinf rahbari — bitta.
  void _toggleClass(String classId) => setState(() {
    _error = null;
    if (!_teacher) {
      _classIds = _classIds.contains(classId) ? const [] : [classId];
      return;
    }
    _classIds = _classIds.contains(classId) ? [..._classIds.where((id) => id != classId)] : [..._classIds, classId];
  });

  StaffDraft? _draft() {
    final phone = uzPhone(_phone.text);
    final name = _name.text.trim();
    if (name.isEmpty || phone == null || _classesMissing || _subjectMissing) return null;
    return StaffDraft(
      fullName: name,
      phone: phone,
      role: _role,
      position: draftPosition(_role, _subject),
      classIds: [..._classIds]..sort(),
      subject: _teacher ? _subject : null,
    );
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _showErrors = true;
      _error = null;
    });
    final draft = _draft();
    if (draft == null) return;
    setState(() => _sending = true);
    try {
      final created = await ref.read(leaderStaffRepositoryProvider).create(draft, submissionKey: _key.keyFor(draft));
      _key.clear();
      ref.invalidate(leaderStaffListProvider);
      if (mounted) setState(() => _created = created);
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi; forma va kalit o'z holicha.
    } on ApiFailure catch (failure) {
      _key.settle(failure);
      if (failure is NetworkFailure) ref.invalidate(leaderStaffListProvider);
      if (mounted) setState(() => _error = staffFailureText(failure));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final created = _created;
    if (created != null) return _done(created);
    final error = _error;
    return ManageScaffold(
      title: 'Yangi xodim',
      fallback: AppRoutes.leaderStaff,
      dock: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (error != null) ...[
            GNote(key: const Key('newStaff.error'), kind: GNoteKind.warn, text: error),
            const SizedBox(height: 10),
          ],
          GButton(
            key: const Key('newStaff.submit'),
            label: "Qo'shish",
            icon: GIcons.userPlus,
            loading: _sending,
            onPressed: _sending ? null : _submit,
          ),
        ],
      ),
      children: [
        GTextField(
          key: const Key('newStaff.name'),
          label: 'Ism familiya',
          hint: 'Masalan: Ergasheva Lola',
          controller: _name,
          maxLength: staffNameMax,
          enabled: !_sending,
          error: _nameError,
          textCapitalization: TextCapitalization.words,
          onChanged: (_) => setState(() => _error = null),
        ),
        GTextField(
          key: const Key('newStaff.phone'),
          label: 'Telefon',
          hint: '+998 90 123 45 67',
          controller: _phone,
          enabled: !_sending,
          error: _phoneError,
          keyboardType: TextInputType.phone,
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d+ \-()]'))],
          onChanged: (_) => setState(() => _error = null),
        ),
        GSection(
          title: 'Rol',
          child: Column(
            children: [
              for (final (index, role) in StaffRole.creatable.indexed) ...[
                if (index > 0) const SizedBox(height: 8),
                GOption(
                  key: Key('newStaff.role.$role'),
                  label: roleLabel(role),
                  subtitle: newStaffRoleHint(role),
                  selected: _role == role,
                  onTap: _sending ? null : () => _setRole(role),
                ),
              ],
              const SizedBox(height: 10),
              const GNote(
                key: Key('newStaff.panelRoles'),
                kind: GNoteKind.plain,
                text: "Navbatchi, admin va buxgalter — Maktab panelida. Psixologni faqat Parvoz operatori qo'shadi.",
              ),
            ],
          ),
        ),
        _classPicker(),
        if (_teacher) _subjectPicker(),
      ],
    );
  }

  Widget _classPicker() {
    final overview = ref.watch(schoolModeOverviewProvider);
    final data = overview.valueOrNull;
    final title = _classIds.isEmpty ? 'Sinf' : 'Sinf$dot${countOf(_classIds.length, 'ta')}';
    final Widget child;
    if (data != null) {
      final classes = [...data.classes]..sort((a, b) => compareClassNames(a.className, b.className));
      child = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final c in classes) _classChip(c)],
          ),
          if (_showErrors && _classesMissing) ...[
            const SizedBox(height: 8),
            Text(_teacher ? 'Kamida bitta sinfni tanlang' : 'Sinfni tanlang', style: GText.error),
          ],
          if (!_teacher) ...[
            const SizedBox(height: 10),
            const GNote(
              kind: GNoteKind.plain,
              text: 'Rahbari bor sinf tanlanmaydi — almashtirish Maktab panelida.',
            ),
          ],
        ],
      );
    } else if (overview.hasError && !overview.isLoading) {
      child = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const GNote(
            key: Key('newStaff.classes.error'),
            kind: GNoteKind.warn,
            text: "Sinflar ro'yxatini yuklab bo'lmadi.",
          ),
          const SizedBox(height: 8),
          GButton(
            key: const Key('newStaff.classes.retry'),
            label: 'Qayta urinish',
            kind: GButtonKind.ghost,
            size: GButtonSize.md,
            onPressed: () => ref.invalidate(schoolModeOverviewProvider),
          ),
        ],
      );
    } else {
      child = const LeaderLoading();
    }
    return GSection(key: const Key('newStaff.classes'), title: title, child: child);
  }

  Widget _classChip(ModeClass c) {
    final taken = !_teacher && c.homeroomName != null;
    final label = taken ? '${classLabel(c.className)}$dot${'rahbari bor'}' : classLabel(c.className);
    return Opacity(
      opacity: taken ? .5 : 1,
      child: PickChip(
        key: Key('newStaff.class.${c.classId}'),
        label: label,
        selected: _classIds.contains(c.classId),
        onTap: taken || _sending ? () {} : () => _toggleClass(c.classId),
      ),
    );
  }

  Widget _subjectPicker() => GSection(
    key: const Key('newStaff.subjects'),
    title: 'Fan',
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final subject in schoolSubjectKeys)
              PickChip(
                key: Key('newStaff.subject.$subject'),
                label: subjectLabel(subject),
                selected: _subject == subject,
                onTap: _sending
                    ? () {}
                    : () => setState(() {
                        _subject = _subject == subject ? null : subject;
                        _error = null;
                      }),
              ),
          ],
        ),
        if (_showErrors && _subjectMissing) ...[
          const SizedBox(height: 8),
          Text('Fanni tanlang', style: GText.error),
        ],
      ],
    ),
  );

  /// Qo'shildi: kod (QR) yoki — kod berilmagan bo'lsa — xodim varag'idan olish.
  Widget _done(CreatedStaff created) {
    final code = created.code;
    return ManageScaffold(
      title: 'Yangi xodim',
      fallback: AppRoutes.leaderStaff,
      dock: GButton(key: const Key('newStaff.finish'), label: 'Tayyor', onPressed: _close),
      children: [
        GNote(
          key: const Key('newStaff.created'),
          kind: GNoteKind.ok,
          icon: GIcons.userCheck,
          text: "${created.staff.fullName} qo'shildi.",
        ),
        if (code != null)
          InviteCodePanel(code: code)
        else ...[
          const GNote(
            key: Key('newStaff.noCode'),
            kind: GNoteKind.warn,
            text: "Ulanish kodi berilmadi — xodim varag'idan «Ulanish kodi» ni bosing.",
          ),
          GButton(
            key: const Key('newStaff.openCard'),
            label: "Xodim varag'i",
            kind: GButtonKind.ghost,
            onPressed: () => context.pushReplacement(AppRoutes.leaderStaffMember(created.staff.id)),
          ),
        ],
      ],
    );
  }
}
