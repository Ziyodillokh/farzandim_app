// E23·b — yo'qlama natijasi: kim nima oldi (kelmadi, kechikdi, karta tegilmagan, darsda yo'q, sababli) va 10 soniya
// ichida «Bekor qilish» (hisoblagich halqasi). Oyna davomida so'rov hali ketmagan — matnlar kelasi zamonda («ketadi»);
// SHADOW rejimida hech kimga xabar ketmaydi.

import 'dart:async';

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/roll_call_controller.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Natija ekranining bloklari (GScreen `children`).
List<Widget> rollCallResultChildren(RollCallState state) {
  final rollCall = state.rollCall!;
  final summary = state.summary!;
  final done = state.phase == RollCallPhase.sent;
  return [
    _ResultHeader(done: done, meta: rollCallMeta(rollCall)),
    if (state.isShadow)
      const GNote(
        key: Key('rollcall.shadow'),
        icon: GIcons.flask,
        text: 'Sinov rejimi — ota-onaga yuborilmaydi.',
      ),
    if (done && state.failure != null)
      const GNote(
        key: Key('rollcall.alreadyTaken'),
        kind: GNoteKind.plain,
        text: "Bu yo'qlama avvalroq tasdiqlangan edi — natija serverdan olindi.",
      ),
    GList(
      key: const Key('rollcall.result'),
      children: _rows(summary, done: done, shadow: state.isShadow),
    ),
  ];
}

List<Widget> _rows(RollCallSummary summary, {required bool done, required bool shadow}) {
  String tense(String past, String future) => done ? past : future;
  final quiet = tense('Sinov rejimi — xabar yuborilmadi', 'Sinov rejimi — xabar yuborilmaydi');
  final rows = <Widget>[
    if (summary.absent > 0)
      _ResultRow(
        key: const Key('rollcall.result.absent'),
        icon: GIcons.xCircle,
        hue: GHue.rose,
        title: '${summary.absent} kelmadi',
        subtitle: shadow ? quiet : tense('Ota-onaga xabar ketdi', 'Ota-onaga xabar ketadi'),
      ),
    if (summary.late > 0)
      _ResultRow(
        key: const Key('rollcall.result.late'),
        icon: GIcons.clock,
        hue: GHue.orange,
        title: '${summary.late} kechikdi',
        subtitle: shadow ? quiet : tense('Davomatga yozildi', 'Davomatga yoziladi'),
      ),
    if (summary.noCardInClass > 0)
      _ResultRow(
        key: const Key('rollcall.result.noCard'),
        icon: GIcons.checkCircle,
        hue: GHue.green,
        title: '${summary.noCardInClass} karta tegilmagan',
        subtitle: tense('Darsda deb belgilandi', 'Darsda deb belgilanadi'),
      ),
    if (summary.notInClass > 0)
      _ResultRow(
        key: const Key('rollcall.result.notInClass'),
        icon: GIcons.warningCircle,
        hue: GHue.gold,
        title: "${summary.notInClass} darsda yo'q",
        subtitle: shadow ? quiet : tense('Sinf rahbariga xabar ketdi', 'Sinf rahbariga xabar ketadi'),
      ),
    if (summary.excused > 0)
      _ResultRow(
        key: const Key('rollcall.result.excused'),
        icon: GIcons.shieldCheck,
        hue: GHue.sky,
        title: '${summary.excused} sababli',
        subtitle: tense('Xabar yuborilmadi', 'Xabar yuborilmaydi'),
      ),
  ];
  if (rows.isNotEmpty) return rows;
  return [
    _ResultRow(
      key: const Key('rollcall.result.allIn'),
      icon: GIcons.checkCircle,
      hue: GHue.green,
      title: 'Hamma darsda',
      subtitle: "${summary.inClass} o'quvchi",
    ),
  ];
}

class _ResultHeader extends StatelessWidget {
  const _ResultHeader({required this.done, required this.meta});

  final bool done;
  final String meta;

  @override
  Widget build(BuildContext context) {
    final hue = done ? GHue.green : GHue.blue;
    return Padding(
      padding: const EdgeInsets.only(top: 40),
      child: Column(
        children: [
          SizedBox.square(
            dimension: 112,
            child: DecoratedBox(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [hue.base.withValues(alpha: .28), hue.base.withValues(alpha: 0)],
                  stops: const [0, .72],
                ),
              ),
              child: Center(
                child: GTile(icon: done ? GIcons.check : GIcons.paperPlaneTilt, hue: hue, size: 64),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Semantics(
            liveRegion: true,
            child: MediaQuery.withClampedTextScaling(
              maxScaleFactor: rollCallHeadingScale,
              child: Text(
                done ? "Yo'qlama yuborildi" : "Yo'qlama yuborilmoqda",
                key: const Key('rollcall.result.title'),
                style: GText.h2,
                textAlign: TextAlign.center,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(meta, style: GText.caption, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}

class _ResultRow extends StatelessWidget {
  const _ResultRow({
    required this.icon,
    required this.hue,
    required this.title,
    required this.subtitle,
    super.key,
  });

  final GIconData icon;
  final GHue hue;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => GListItem(
    leading: GTile(icon: icon, hue: hue, size: 36),
    title: title,
    subtitle: subtitle,
    showChevron: false,
  );
}

/// «Bekor qilish» — qolgan soniyalar halqada (10 → 0). Soniya almashgandagina qayta chiziladi.
class RollCallUndoButton extends ConsumerStatefulWidget {
  const RollCallUndoButton({required this.state, required this.onUndo, super.key});

  final RollCallState state;
  final VoidCallback onUndo;

  @override
  ConsumerState<RollCallUndoButton> createState() => _RollCallUndoButtonState();
}

class _RollCallUndoButtonState extends ConsumerState<RollCallUndoButton> {
  static const _tick = Duration(milliseconds: 250);
  static const _ringColor = Color(0xFF7DA6FF);

  Timer? _timer;
  int _seconds = 0;

  int _secondsLeft() => widget.state.undoSecondsLeft(ref.read(attendanceClockProvider)());

  @override
  void initState() {
    super.initState();
    _seconds = _secondsLeft();
    _timer = Timer.periodic(_tick, (_) {
      final seconds = _secondsLeft();
      if (seconds != _seconds && mounted) setState(() => _seconds = seconds);
    });
  }

  @override
  void didUpdateWidget(RollCallUndoButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    _seconds = _secondsLeft();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final progress = _seconds / rollCallUndoDelay.inSeconds;
    return GPressable(
      key: const Key('rollcall.undo'),
      onTap: widget.onUndo,
      semanticLabel: 'Bekor qilish, $_seconds soniya qoldi',
      child: GGlass(
        radius: 20,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        child: Row(
          children: [
            const GIcon(GIcons.arrowCounterClockwise, size: 20, color: GColors.link, secondaryOpacity: 0),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                'Bekor qilish',
                style: GText.onest(15, weight: FontWeight.w600),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            const SizedBox(width: 12),
            SizedBox.square(
              dimension: 36,
              child: CustomPaint(
                painter: GProgressRingPainter(progress, stroke: 3, colors: const [_ringColor, _ringColor]),
                child: Padding(
                  padding: const EdgeInsets.all(9),
                  child: FittedBox(
                    child: Text(
                      '$_seconds',
                      key: const Key('rollcall.undo.seconds'),
                      style: GText.display(13).copyWith(color: GColors.link),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
