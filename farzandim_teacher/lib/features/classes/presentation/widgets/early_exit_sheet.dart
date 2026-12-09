// Erta ketish so'rovi varag'i (E20, TZ U32): ketish vaqti va qolgan daqiqalar, kim olib ketadi, sabab; «Rad etish» va
// «Tasdiqlash» (barmoq izi / PIN). Qaror optimistik emas: tasdiq oynasi so'rov ichida ochiladi (`StepUpPromptHost`),
// yopilsa — hech narsa bo'lmaydi (xabarsiz). Rad etish — tayyor sababni tanlab (ota-onaga boradigan matni ko'rinadi).
// Panelda hal qilingan (409) — varaq joriy holatni ko'rsatadi; bugungi bo'lmagan (403) — panelga yo'naltiradi.
// Bajarildi — varaq yopiladi va natijani qaytaradi (ro'yxat xabar ko'rsatadi).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exit_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// `null` — varaq yopildi (qaror qilinmadi).
Future<ActionResult<EarlyExit>?> showEarlyExitSheet(BuildContext context, {required String id}) =>
    showGSheet<ActionResult<EarlyExit>>(context, builder: (context) => EarlyExitSheet(id: id));

typedef _Notice = ({String text, GNoteKind kind});

class EarlyExitSheet extends ConsumerStatefulWidget {
  const EarlyExitSheet({required this.id, super.key});

  final String id;

  @override
  ConsumerState<EarlyExitSheet> createState() => _EarlyExitSheetState();
}

class _EarlyExitSheetState extends ConsumerState<EarlyExitSheet> {
  bool _rejecting = false;
  EarlyExitRejectReason? _reason;
  _Notice? _notice;

  /// Telefonda qaror qilib bo'lmaydi (bugungi emas) — faqat «Yopish».
  bool _outsideWindow = false;

  Future<void> _decide(EarlyExitDecision decision) async {
    setState(() => _notice = null);
    final result = await ref.read(earlyExitsControllerProvider.notifier).decide(widget.id, decision);
    if (!mounted) return;
    if (result is ActionDone<EarlyExit>) {
      Navigator.of(context).pop(result);
      return;
    }
    setState(() {
      switch (result) {
        case ActionStale():
          _rejecting = false;
          _notice = (text: earlyExitStaleText, kind: GNoteKind.info);
        case ActionOutsideWindow():
          _outsideWindow = true;
          _notice = (text: earlyExitOutsideText, kind: GNoteKind.warn);
        case ActionFailed(:final failure):
          _notice = (text: failureText(failure), kind: GNoteKind.warn);
        case ActionDone() || ActionCancelled() || ActionSkipped():
          break;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(earlyExitsControllerProvider).valueOrNull;
    final item = list?.items.where((exit) => exit.id == widget.id).firstOrNull;
    if (item == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          const GNote(key: Key('exit.missing'), kind: GNoteKind.warn, text: earlyExitMissingText),
          const SizedBox(height: 18),
          _closeButton(context),
        ],
      );
    }
    final busy = list!.isBusy(item.id);
    final now = ref.watch(attendanceClockProvider)();
    final notice = _notice;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        SheetStudentHeader(
          icon: GIcons.doorOpen,
          hue: GHue.rose,
          eyebrow: ["Erta ketish so'rovi", if (item.className.isNotEmpty) item.className].join(' · '),
          name: item.studentName,
          nameKey: const Key('exit.name'),
        ),
        const SizedBox(height: 8),
        SheetInfoRow(
          icon: GIcons.clock,
          label: 'Ketish vaqti',
          value: item.time,
          trailing: item.isPending ? earlyExitChip(item, now) : null,
        ),
        const Divider(height: 1, thickness: 1, color: GColors.divider),
        SheetInfoRow(icon: GIcons.user, label: 'Olib ketadi', value: item.pickupBy.isEmpty ? '—' : item.pickupBy),
        const Divider(height: 1, thickness: 1, color: GColors.divider),
        SheetInfoRow(icon: GIcons.chatCircleText, label: 'Sabab', value: item.reason.isEmpty ? '—' : item.reason),
        if (!item.isPending) ...[
          const SizedBox(height: 12),
          GNote(
            key: const Key('exit.decision'),
            kind: item.status == EarlyExitStatus.approved ? GNoteKind.ok : GNoteKind.sos,
            icon: item.status.icon,
            text: earlyExitDecisionText(item),
          ),
        ],
        if (notice != null) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('exit.notice'), kind: notice.kind, text: notice.text),
        ],
        const SizedBox(height: 18),
        ..._actions(context, item, busy: busy),
      ],
    );
  }

  List<Widget> _actions(BuildContext context, EarlyExit item, {required bool busy}) {
    if (!item.isPending || _outsideWindow) return [_closeButton(context)];
    if (!_rejecting) {
      return [
        ButtonPair(
          secondary: GButton(
            key: const Key('exit.reject'),
            label: 'Rad etish',
            kind: GButtonKind.ghost,
            onPressed: busy ? null : () => setState(() => _rejecting = true),
          ),
          primary: GButton(
            key: const Key('exit.approve'),
            label: 'Tasdiqlash',
            icon: GIcons.fingerprint,
            loading: busy,
            onPressed: () => _decide(const EarlyExitDecision.approve()),
          ),
        ),
      ];
    }
    final reason = _reason;
    return [
      Text('Rad etish sababi', style: GText.fieldLabel),
      const SizedBox(height: 4),
      Text('Tanlangan sabab ota-onaga xabar bilan boradi.', style: GText.caption),
      const SizedBox(height: 10),
      for (final option in EarlyExitRejectReason.values) ...[
        GOption(
          key: Key('exit.reason.${option.name}'),
          label: option.label,
          subtitle: 'Ota-onaga: «${option.parentText}»',
          selected: reason == option,
          onTap: busy ? null : () => setState(() => _reason = option),
        ),
        const SizedBox(height: 8),
      ],
      const SizedBox(height: 10),
      ButtonPair(
        secondary: GButton(
          key: const Key('exit.rejectBack'),
          label: 'Orqaga',
          kind: GButtonKind.ghost,
          onPressed: busy ? null : () => setState(() => _rejecting = false),
        ),
        primary: GButton(
          key: const Key('exit.rejectSend'),
          label: 'Rad etish',
          loading: busy,
          onPressed: reason == null ? null : () => _decide(EarlyExitDecision.reject(reason)),
        ),
      ),
    ];
  }

  static Widget _closeButton(BuildContext context) => GButton(
    key: const Key('exit.close'),
    label: 'Yopish',
    kind: GButtonKind.ghost,
    size: GButtonSize.second,
    onPressed: () => Navigator.of(context).pop(),
  );
}
