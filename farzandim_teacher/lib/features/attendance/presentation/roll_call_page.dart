// 1-dars yo'qlamasi (E23) va natijasi (E23·b; TZ U37–U39) — `/classes/<classId>/rollcall`, push bosilganda ham shu
// yerga. Holatlar (RollCallController): tahrir → «Tasdiqlash · N kelmadi» → 10 soniyalik «Bekor qilish» → yuborildi;
// to'siq (AUTO, oyna ochilmagan / yopilgan, tasdiqlangan) — sababi bilan. O'qituvchi bir nechta sinf yo'qlamasini olishi
// mumkin (o'rinbosar): ekran faqat yo'ldagi sinfni ko'rsatadi; u `current` ro'yxatida bo'lmasa — sababi va men oladigan
// boshqa ochiq yo'qlamalar (bosilsa — o'shaning ekrani). Xatolar ekranning o'zida (GNote) — tab menyusi ustida
// SnackBar ko'rinmay qolardi.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/roll_call_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_editor.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_result.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _title = "1-dars yo'qlamasi";
const _shortTitle = "Yo'qlama";

class RollCallPage extends ConsumerStatefulWidget {
  const RollCallPage({required this.classId, super.key});

  final String classId;

  @override
  ConsumerState<RollCallPage> createState() => _RollCallPageState();
}

class _RollCallPageState extends ConsumerState<RollCallPage> {
  /// «Eshikdan kirganlar» ro'yxati ochiqmi.
  bool _enteredOpen = false;

  /// Pastga tortib yangilash xatosi (keyingi muvaffaqiyatli yangilash yoki amal bilan tozalanadi).
  ApiFailure? _refreshFailure;

  AutoDisposeFamilyAsyncNotifierProvider<RollCallController, RollCallState, String> get _provider =>
      rollCallControllerProvider(widget.classId);

  RollCallController get _controller => ref.read(_provider.notifier);

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.classes);

  Future<void> _refresh() async {
    if (ref.read(_provider).valueOrNull == null) {
      ref.invalidate(_provider);
      try {
        await ref.read(_provider.future);
      } on ApiFailure {
        // Xato ekranning o'zida ko'rinadi.
      }
      return;
    }
    ref.invalidate(rollCallBoardProvider);
    final failure = await _controller.refresh();
    if (mounted) setState(() => _refreshFailure = failure);
  }

  void _mark(RollCallStudent student, RollCallOutcome outcome) {
    if (_controller.setMark(student.id, outcome)) setState(() => _refreshFailure = null);
  }

  void _confirm() {
    if (_controller.confirm()) setState(() => _refreshFailure = null);
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(_provider);
    return switch (async) {
      AsyncData(:final value) => _forState(value),
      AsyncError(:final error) when !async.isLoading => GScreen(
        onRefresh: _refresh,
        top: _TopBar(onBack: _close),
        children: [
          GNote(
            key: const Key('rollcall.error'),
            kind: GNoteKind.warn,
            text: error is ApiFailure ? failureText(error) : "Yo'qlamani yuklab bo'lmadi. Qayta urinib ko'ring.",
          ),
          GButton(
            key: const Key('rollcall.retry'),
            label: 'Qayta urinish',
            kind: GButtonKind.ghost,
            onPressed: _refresh,
          ),
        ],
      ),
      _ => GScreen(
        top: _TopBar(onBack: _close),
        children: const [
          Padding(
            padding: EdgeInsets.all(32),
            child: Center(child: CircularProgressIndicator()),
          ),
        ],
      ),
    };
  }

  Widget _forState(RollCallState state) {
    final rollCall = state.rollCall;
    return switch (state.phase) {
      RollCallPhase.editing when rollCall != null => _editing(state, rollCall),
      RollCallPhase.undoWindow || RollCallPhase.sending || RollCallPhase.sent when rollCall != null => _result(state),
      _ => _blocked(state),
    };
  }

  Widget _editing(RollCallState state, RollCall rollCall) {
    final failure = state.failure;
    final refreshFailure = _refreshFailure;
    return GScreen(
      key: const Key('rollcall.editing'),
      onRefresh: _refresh,
      top: _TopBar(onBack: _close, rollCall: rollCall),
      // Tugma bir qatorli — katta shriftda ham «N kelmadi» qirqilmasin.
      dock: MediaQuery.withClampedTextScaling(
        maxScaleFactor: rollCallLargeText,
        child: GButton(
          key: const Key('rollcall.confirm'),
          label: confirmLabel(state.summary!.absent),
          icon: GIcons.check,
          onPressed: state.canEdit ? _confirm : null,
        ),
      ),
      children: [
        if (state.isShadow)
          const GNote(key: Key('rollcall.shadow'), icon: GIcons.flask, text: 'Sinov rejimi — ota-onaga yuborilmaydi.'),
        if (failure != null)
          GNote(key: const Key('rollcall.failure'), kind: GNoteKind.warn, text: sendFailureText(failure)),
        if (refreshFailure != null)
          GNote(key: const Key('rollcall.refreshFailure'), kind: GNoteKind.warn, text: failureText(refreshFailure)),
        ...rollCallEditorChildren(
          state: state,
          rollCall: rollCall,
          enteredOpen: _enteredOpen,
          onToggleEntered: () => setState(() => _enteredOpen = !_enteredOpen),
          onMark: _mark,
        ),
      ],
    );
  }

  Widget _result(RollCallState state) {
    final undo = state.phase == RollCallPhase.undoWindow;
    return GScreen(
      key: const Key('rollcall.resultScreen'),
      dock: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (undo) ...[
            RollCallUndoButton(state: state, onUndo: () => _controller.undo()),
            const SizedBox(height: 12),
          ],
          GButton(
            key: const Key('rollcall.close'),
            label: 'Yopish',
            kind: GButtonKind.ghost,
            size: GButtonSize.second,
            onPressed: _close,
          ),
        ],
      ),
      children: [
        ...rollCallResultChildren(state),
        if (state.phase == RollCallPhase.sent) _OtherRollCalls(classId: widget.classId),
      ],
    );
  }

  Widget _blocked(RollCallState state) {
    final text = rollCallBlockText(state.block ?? RollCallBlock.missing);
    final refreshFailure = _refreshFailure;
    return GScreen(
      key: const Key('rollcall.blocked'),
      onRefresh: _refresh,
      top: _TopBar(onBack: _close),
      children: [
        if (refreshFailure != null)
          GNote(key: const Key('rollcall.refreshFailure'), kind: GNoteKind.warn, text: failureText(refreshFailure)),
        Padding(
          padding: const EdgeInsets.only(top: 24),
          child: Column(
            children: [
              GTile(icon: text.icon, hue: GHue.slate, size: 64),
              const SizedBox(height: 16),
              Text(text.title, key: const Key('rollcall.blocked.title'), style: GText.h3, textAlign: TextAlign.center),
              const SizedBox(height: 6),
              Text(text.body, style: GText.body, textAlign: TextAlign.center),
            ],
          ),
        ),
        if (state.block == RollCallBlock.missing) _OtherRollCalls(classId: widget.classId),
        GButton(
          key: const Key('rollcall.reload'),
          label: 'Yangilash',
          kind: GButtonKind.ghost,
          icon: GIcons.arrowClockwise,
          onPressed: _refresh,
        ),
      ],
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.onBack, this.rollCall});

  final VoidCallback onBack;

  /// Berilsa — oyna yopilishigacha qolgan daqiqalar.
  final RollCall? rollCall;

  @override
  Widget build(BuildContext context) {
    final current = rollCall;
    final chip = current == null ? null : _MinutesLeftChip(closesAt: current.closesAt);
    final back = GIconButton(
      key: const Key('rollcall.back'),
      icon: GIcons.arrowLeft,
      label: 'Orqaga',
      onPressed: onBack,
    );
    if (!isLargeText(context)) return GTopBar(title: _title, leading: back, actions: [?chip]);
    // Katta shriftda: qisqa sarlavha («1-dars» kartada yozilgan), daqiqa belgisi — sarlavha ostida.
    // Aks holda sarlavha so'z o'rtasidan bo'linadi.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GTopBar(title: _shortTitle, leading: back),
        if (chip != null) ...[const SizedBox(height: 8), chip],
      ],
    );
  }
}

/// «17 daq» — yo'qlama oynasi yopilishigacha (server soati bo'yicha; daqiqa almashgandagina qayta chiziladi).
class _MinutesLeftChip extends ConsumerStatefulWidget {
  const _MinutesLeftChip({required this.closesAt});

  final String closesAt;

  @override
  ConsumerState<_MinutesLeftChip> createState() => _MinutesLeftChipState();
}

class _MinutesLeftChipState extends ConsumerState<_MinutesLeftChip> {
  static const _tick = Duration(seconds: 5);

  Timer? _timer;
  int _minutes = 0;

  int _minutesLeft() => minutesLeftUntil(widget.closesAt, ref.read(attendanceClockProvider)());

  @override
  void initState() {
    super.initState();
    _minutes = _minutesLeft();
    _timer = Timer.periodic(_tick, (_) {
      final minutes = _minutesLeft();
      if (minutes != _minutes && mounted) setState(() => _minutes = minutes);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: _minutes > 0 ? "Yo'qlama oynasi yopilishiga $_minutes daqiqa qoldi" : "Yo'qlama oynasi yopildi",
    child: ExcludeSemantics(
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: rollCallLargeText,
        child: GChip(
          key: const Key('rollcall.minutes'),
          label: minutesLeftLabel(_minutes),
          kind: _minutes > 0 ? GChipKind.warn : GChipKind.neutral,
          icon: GIcons.timer,
        ),
      ),
    ),
  );
}

/// Men oladigan boshqa ochiq yo'qlamalar (masalan, o'rinbosar sifatida) — bosilsa o'shaning ekrani.
class _OtherRollCalls extends ConsumerWidget {
  const _OtherRollCalls({required this.classId});

  final String classId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final board = ref.watch(rollCallBoardProvider).valueOrNull;
    final others = board?.open.where((item) => item.classId != classId).toList() ?? const <RollCall>[];
    if (others.isEmpty) return const SizedBox.shrink();
    final now = ref.watch(attendanceClockProvider)();
    return GSection(
      key: const Key('rollcall.others'),
      title: "Boshqa yo'qlamalar",
      child: GList(
        children: [
          for (final item in others)
            GListItem(
              key: Key('rollcall.other.${item.classId}'),
              leading: const GTile(icon: GIcons.listChecks, size: 36),
              title: '${item.className} · ${item.periodNo}-dars',
              subtitle: '${item.lessonStart} · ${_windowLeft(item.minutesLeft(now))}',
              onTap: () => context.go(AppRoutes.rollCall(item.classId)),
            ),
        ],
      ),
    );
  }
}

String _windowLeft(int minutes) => minutes > 0 ? '$minutes daq qoldi' : 'oyna yopilmoqda';
