// Davomat ziddiyati varag'i (E23·c, TZ U31, U39): eshik nima dedi va xodim / 1-dars yo'qlamasi nima dedi; «Darsda yo'q»
// da ota-onaga xabargacha qolgan vaqt. Tugmalar tur bo'yicha (`ConflictKindLook.choices`) — bittasi bosilsa server
// qiymati darhol ketadi (qayta tasdiqsiz, 1–2 bosish). Bajarildi — varaq yopiladi va natijani qaytaradi (ro'yxat
// xabar ko'rsatadi; hal qilingani ro'yxatdan chiqadi). Boshqa joyda hal qilingan yoki o'quvchi qaytib kirgan (409) —
// ro'yxat yangilanadi, varaq buni aytadi; xato — varaqda, tugmalar qayta bosiladi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/conflicts_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflict_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/parent_notice_chip.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Hal qilingan ziddiyat va bosilgan tugma.
typedef ConflictOutcome = ({String studentName, ConflictChoice choice});

/// `null` — varaq yopildi (hal qilinmadi).
Future<ConflictOutcome?> showConflictSheet(BuildContext context, {required String id}) =>
    showGSheet<ConflictOutcome>(context, builder: (context) => ConflictSheet(id: id));

typedef _Notice = ({String text, GNoteKind kind});

class ConflictSheet extends ConsumerStatefulWidget {
  const ConflictSheet({required this.id, super.key});

  final String id;

  @override
  ConsumerState<ConflictSheet> createState() => _ConflictSheetState();
}

class _ConflictSheetState extends ConsumerState<ConflictSheet> {
  /// So'rovi ketayotgan tugma (aylanuvchi belgi faqat unda).
  ConflictChoice? _sending;
  _Notice? _notice;

  /// 409 — boshqa joyda hal qilingan; ro'yxatdan chiqqan bo'lsa, «topilmadi» o'rniga shu aytiladi.
  bool _stale = false;

  /// Telefonda hal qilib bo'lmaydi (`403 MOBILE_DATE_LIMIT`) — faqat «Yopish».
  bool _outsideWindow = false;

  /// Hal qilingach varaq yopilayotganda ziddiyat ro'yxatdan chiqqan bo'ladi — yopilish animatsiyasida oxirgi ko'rinishi.
  AttendanceConflict? _last;
  bool _closing = false;

  Future<void> _resolve(ConflictChoice choice) async {
    setState(() {
      _notice = null;
      _sending = choice;
    });
    final result = await ref.read(conflictsControllerProvider.notifier).resolve(widget.id, choice.resolution);
    if (!mounted) return;
    if (result case ActionDone(:final value)) {
      _closing = true;
      Navigator.of(context).pop<ConflictOutcome>((studentName: value.studentName, choice: choice));
      return;
    }
    setState(() {
      _sending = null;
      switch (result) {
        case ActionStale():
          _stale = true;
          _notice = (text: conflictStaleText, kind: GNoteKind.info);
        case ActionOutsideWindow():
          _outsideWindow = true;
          _notice = (text: outsideWindowText, kind: GNoteKind.warn);
        case ActionFailed(:final failure):
          _notice = (text: failureText(failure), kind: GNoteKind.warn);
        case ActionDone() || ActionCancelled() || ActionSkipped():
          break;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(conflictsControllerProvider).valueOrNull;
    final found = list?.items.where((conflict) => conflict.id == widget.id).firstOrNull;
    final item = found ?? (_closing ? _last : null);
    if (item == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          GNote(
            key: Key(_stale ? 'conflict.stale' : 'conflict.missing'),
            kind: _stale ? GNoteKind.info : GNoteKind.warn,
            text: _stale ? conflictStaleText : conflictMissingText,
          ),
          const SizedBox(height: 18),
          _closeButton(context),
        ],
      );
    }
    _last = item;
    final busy = list?.isBusy(item.id) ?? false;
    final notice = _notice;
    final facts = conflictFacts(item);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        SheetStudentHeader(
          icon: GIcons.warningCircle,
          hue: GHue.orange,
          eyebrow: ['Davomat ziddiyati', if (item.className.isNotEmpty) item.className].join(' · '),
          name: item.studentName,
          nameKey: const Key('conflict.name'),
        ),
        const SizedBox(height: 8),
        for (final (index, fact) in facts.indexed) ...[
          if (index > 0) const Divider(height: 1, thickness: 1, color: GColors.divider),
          SheetInfoRow(
            key: Key('conflict.fact.$index'),
            icon: fact.icon,
            label: fact.label,
            value: fact.value,
            // Ota-onaga xabargacha vaqt — yo'qlama qatorida (kanvasdagidek).
            trailing: item.kind == ConflictKind.notInClass && index == facts.length - 1
                ? ParentNoticeChip(key: const Key('conflict.parentNotice'), conflict: item)
                : null,
          ),
        ],
        if (notice != null) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('conflict.notice'), kind: notice.kind, text: notice.text),
        ],
        const SizedBox(height: 18),
        if (_outsideWindow)
          _closeButton(context)
        else
          _ChoiceButtons(item: item, busy: busy, sending: _sending, onPick: _resolve),
      ],
    );
  }

  static Widget _closeButton(BuildContext context) => GButton(
    key: const Key('conflict.close'),
    label: 'Yopish',
    kind: GButtonKind.ghost,
    size: GButtonSize.second,
    onPressed: () => Navigator.of(context).pop(),
  );
}

/// Asosiy tugma to'liq kenglikda (tepada), qolganlari ostida yonma-yon — yozuvi yarim kenglikka sig'sa; aks holda va
/// katta shriftda hammasi ustma-ust (yozuv «Ruxsat bilan ch…» bo'lib qolmaydi).
class _ChoiceButtons extends StatelessWidget {
  const _ChoiceButtons({required this.item, required this.busy, required this.sending, required this.onPick});

  final AttendanceConflict item;
  final bool busy;
  final ConflictChoice? sending;
  final ValueChanged<ConflictChoice> onPick;

  static const _pairGap = 12.0;

  /// `GButtonSize.second` ning ichki gorizontal chekinishi (`GButton` bilan bir xil).
  static const _ghostPadding = 16.0;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final choices = item.kind.choices;
    final primary = choices.first;
    final rest = choices.skip(1).toList();
    Widget button(ConflictChoice choice, {required bool main}) => GButton(
      key: Key('conflict.choice.${choice.name}'),
      label: choice.labelFor(large: large),
      icon: main ? GIcons.checkCircle : null,
      kind: main ? GButtonKind.primary : GButtonKind.ghost,
      size: main ? GButtonSize.lg : GButtonSize.second,
      loading: busy && sending == choice,
      onPressed: busy ? null : () => onPick(choice),
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        final halfWidth = (constraints.maxWidth - _pairGap) / 2 - 2 * _ghostPadding;
        final stacked =
            large ||
            rest.length == 1 ||
            rest.any((choice) => !_fitsOneLine(context, choice.labelFor(large: large), halfWidth));
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            button(primary, main: true),
            const SizedBox(height: 10),
            if (stacked)
              for (final (index, choice) in rest.indexed) ...[
                if (index > 0) const SizedBox(height: 10),
                button(choice, main: false),
              ]
            else
              Row(
                children: [
                  for (final (index, choice) in rest.indexed) ...[
                    if (index > 0) const SizedBox(width: _pairGap),
                    Expanded(child: button(choice, main: false)),
                  ],
                ],
              ),
          ],
        );
      },
    );
  }

  static bool _fitsOneLine(BuildContext context, String label, double width) {
    final painter = TextPainter(
      text: TextSpan(text: label, style: GText.button2),
      textScaler: MediaQuery.textScalerOf(context),
      textDirection: Directionality.of(context),
      maxLines: 1,
    )..layout();
    final fits = painter.width <= width;
    painter.dispose();
    return fits;
  }
}
