// «Favqulodda» (TZ U57, dizayn D11): butun maktabda School Mode o'chadi — hamma telefonlar ochiladi. Barmoq izi o'rniga
// 3 soniya bosib turish (tezlik muhim; qisqa bosish hech narsa qilmaydi). Sabab bir bosishda (Evakuatsiya tanlangan
// turadi), «Boshqa» — izoh bilan. «Ota-onalarga xabar» — ixtiyoriy (sukut — o'chiq): yoqilsa, tayyor matn («Bolalar
// xavfsiz joyda», o'zgartirsa bo'ladi) so'rov bilan ketadi va server rejimni yoqqach shoshilinch e'lon yuboradi (xabar
// ketmasa ham rejim yoqiladi — natija ko'rsatiladi). Yoqilgach: tepada qizil tasma va «Qaytarish» (PIN / barmoq izi),
// «Ota-onalarga e'lon» — alohida e'lon uchun qoladi.
//
// Server rejimni Toshkent kuni oxirigacha yoqadi — ertaga School Mode o'zi qaytadi (dizayndagi «60 daqiqa» emas).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show WordSafeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show countOf;
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/hold_button.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/school_mode_card.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class EmergencyPage extends ConsumerStatefulWidget {
  const EmergencyPage({super.key});

  @override
  ConsumerState<EmergencyPage> createState() => _EmergencyPageState();
}

/// Bitta yoqish: sabab va ota-onalarga xabar (`null` — xabarsiz). Ikkalasidan biri o'zgarsa — yangi kalit.
typedef _TurnOn = ({String reason, String? parentMessage});

class _EmergencyPageState extends ConsumerState<EmergencyPage> {
  final _note = TextEditingController();
  final _parentText = TextEditingController(text: emergencyParentDefault);
  final _key = ActionKey<_TurnOn>();
  EmergencyReason _reason = EmergencyReason.evacuation;
  bool _notifyParents = false;
  bool _sending = false;
  bool _showErrors = false;
  String? _error;
  EmergencyParentMessage? _parentResult;

  @override
  void dispose() {
    _note.dispose();
    _parentText.dispose();
    super.dispose();
  }

  /// Serverga ketadigan xabar; o'chiq bo'lsa — `null`.
  String? get _parentMessage => _notifyParents ? _parentText.text.trim() : null;

  String? get _parentError => _showErrors && _parentMessage == '' ? 'Xabar matnini yozing' : null;

  /// Serverga ketadigan sabab: «Evakuatsiya», «Zilzila» yoki «Boshqa» izohi.
  String get _reasonText => switch (_reason) {
    EmergencyReason.other => _note.text.trim(),
    final reason => emergencyReasonTitle(reason),
  };

  String? get _noteError =>
      _showErrors && _reason == EmergencyReason.other && _note.text.trim().isEmpty ? 'Sababni qisqa yozing' : null;

  void _select(EmergencyReason reason) => setState(() {
    _reason = reason;
    _error = null;
  });

  Future<void> _turnOn() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _showErrors = true;
      _error = null;
    });
    final reason = _reasonText;
    final parentMessage = _parentMessage;
    if (reason.isEmpty || parentMessage == '') return;
    setState(() => _sending = true);
    try {
      final state = await ref
          .read(schoolModeRepositoryProvider)
          .turnOn(
            reason: reason,
            parentMessage: parentMessage,
            submissionKey: _key.keyFor((reason: reason, parentMessage: parentMessage)),
          );
      _key.clear();
      if (mounted) setState(() => _parentResult = state.parentMessage);
      _refresh();
    } on ApiFailure catch (failure) {
      _key.settle(failure);
      // Allaqachon yoqilgan (409) — holat yangilanadi, sahifa qizil tasmani ko'rsatadi.
      if (failure case RequestFailure(statusCode: 409)) _refresh();
      if (mounted) setState(() => _error = emergencyFailureText(failure, turningOn: true));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _refresh() => ref
    ..invalidate(schoolModeOverviewProvider)
    ..invalidate(leaderHomeProvider);

  Future<void> _reload() async {
    _refresh();
    try {
      await ref.read(schoolModeOverviewProvider.future);
    } on ApiFailure {
      return;
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(staffMeProvider).valueOrNull;
    final canSwitch = leaderCan(me, LeaderPermission.emergency);
    final overview = ref.watch(schoolModeOverviewProvider);
    final emergency = overview.valueOrNull?.emergency;
    final active = emergency?.active ?? false;
    final error = _error;
    return ManageScaffold(
      title: 'Favqulodda',
      fallback: AppRoutes.leaderManage,
      onRefresh: _reload,
      dock: active || overview.valueOrNull == null
          ? null
          : Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (error != null) ...[
                  GNote(key: const Key('emergency.error'), kind: GNoteKind.warn, text: error),
                  const SizedBox(height: 10),
                ],
                HoldToConfirmButton(
                  key: const Key('emergency.hold'),
                  label: 'Bosib turing · 3 soniya',
                  semanticLabel: 'Favqulodda rejimni yoqish — 3 soniya bosib turing',
                  loading: _sending,
                  onConfirmed: _sending || !canSwitch ? null : _turnOn,
                ),
              ],
            ),
      children: leaderStateChildren(
        value: overview,
        keyPrefix: 'emergency',
        onRetry: _reload,
        generatedAt: (data) => data.now,
        content: (data) =>
            active && emergency != null ? _activeContent(emergency, canRestore: canSwitch, me: me) : _form(data),
      ),
    );
  }

  /// Yoqilgan: qizil tasma, «Qaytarish», ota-onalarga xabar natijasi (so'ralgan bo'lsa) va e'lon (ixtiyoriy).
  List<Widget> _activeContent(EmergencyState emergency, {required bool canRestore, required StaffMe? me}) => [
    EmergencyBand(emergency: emergency, canRestore: canRestore),
    if (_parentResult case final result?)
      GNote(
        key: const Key('emergency.parentResult'),
        kind: result.sent ? GNoteKind.ok : GNoteKind.warn,
        icon: result.sent ? GIcons.checkCircle : GIcons.megaphoneSimple,
        text: emergencyParentResultText(result),
      )
    else
      const GNote(
        key: Key('emergency.parentsHint'),
        icon: GIcons.megaphoneSimple,
        text: "Ota-onalarga xabar — ixtiyoriy: masalan, «Bolalar xavfsiz joyda». E'lon alohida yuboriladi.",
      ),
    if (LeaderPermission.canAnnounce(me))
      GButton(
        key: const Key('emergency.announce'),
        label: "Ota-onalarga e'lon",
        icon: GIcons.megaphoneSimple,
        kind: GButtonKind.ghost,
        onPressed: () => context.push(AppRoutes.leaderAnnounce),
      ),
  ];

  List<Widget> _form(SchoolModeOverview overview) => [
    GGlass(
      key: const Key('emergency.hero'),
      kind: GGlassKind.feat,
      glowHue: GHue.rose,
      child: Row(
        children: [
          const GTile(icon: GIcons.siren, hue: GHue.rose),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Hamma telefonlar ochiladi', style: GText.itemTitle),
                const SizedBox(height: 2),
                Text("School Mode butun maktabda o'chadi", style: GText.caption),
              ],
            ),
          ),
        ],
      ),
    ),
    GSection(
      title: 'Sabab',
      child: Column(
        children: [
          for (final (index, reason) in EmergencyReason.values.indexed) ...[
            if (index > 0) const SizedBox(height: 8),
            GOption(
              key: Key('emergency.reason.${reason.name}'),
              label: emergencyReasonTitle(reason),
              subtitle: emergencyReasonHint(reason),
              selected: _reason == reason,
              onTap: _sending ? null : () => _select(reason),
            ),
          ],
        ],
      ),
    ),
    if (_reason == EmergencyReason.other)
      GTextField(
        key: const Key('emergency.note'),
        label: 'Izoh',
        hint: 'Masalan: suv quvuri yorildi',
        controller: _note,
        maxLength: emergencyNoteMax,
        enabled: !_sending,
        error: _noteError,
        textCapitalization: TextCapitalization.sentences,
        onChanged: (_) => setState(() => _error = null),
      ),
    _ParentMessageRow(
      enabled: !_sending,
      value: _notifyParents,
      onChanged: (value) => setState(() {
        _notifyParents = value;
        _error = null;
      }),
    ),
    if (_notifyParents)
      GTextField(
        key: const Key('emergency.parentText'),
        label: 'Xabar matni',
        hint: emergencyParentDefault,
        controller: _parentText,
        maxLength: emergencyParentMax,
        enabled: !_sending,
        error: _parentError,
        textCapitalization: TextCapitalization.sentences,
        onChanged: (_) => setState(() => _error = null),
      ),
    GList(
      children: [
        GListItem(
          key: const Key('emergency.phones'),
          leading: const GTile(icon: GIcons.deviceMobile, size: 40),
          title: overview.studentPhones > 0 ? "${countOf(overview.studentPhones, 'telefon')} ochiladi" : 'Telefonlar',
          subtitle: 'Bir daqiqa ichida',
        ),
        const GListItem(
          key: Key('emergency.until'),
          leading: GTile(icon: GIcons.clockCountdown, hue: GHue.gold, size: 40),
          title: "O'zi qaytadi",
          subtitle: 'Kun oxirida — ertaga School Mode yana ishlaydi',
        ),
      ],
    ),
  ];
}

/// «Ota-onalarga xabar» (D11): o'chiq turadi; yoqilsa — matn maydoni ochiladi.
class _ParentMessageRow extends StatelessWidget {
  const _ParentMessageRow({required this.enabled, required this.value, required this.onChanged});

  final bool enabled;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => GGlass(
    key: const Key('emergency.parents'),
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
    child: Row(
      children: [
        const GTile(icon: GIcons.megaphoneSimple, hue: GHue.gold, size: 40),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // «Ota-onalarga» chiziqchadan bo'linmasin.
              WordSafeText('Ota\u2060-\u2060onalarga xabar', style: GText.itemTitle, maxLines: 2),
              const SizedBox(height: 2),
              Text(value ? 'Yoqilgach darhol yuboriladi' : 'Ixtiyoriy', style: GText.caption),
            ],
          ),
        ),
        const SizedBox(width: 8),
        GSwitch(
          key: const Key('emergency.parents.switch'),
          value: value,
          semanticLabel: 'Ota-onalarga xabar',
          onChanged: enabled ? onChanged : null,
        ),
      ],
    ),
  );
}
