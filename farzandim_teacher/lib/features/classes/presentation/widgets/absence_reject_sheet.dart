// «Sababli» arizani rad etish varag'i (E24, U35): sabab majburiy (≤ 200 belgi) — ota-ona ilovasidagi tarixda
// ko'rinadi. Yuborishni chaqiruvchi beradi (`AbsenceNoticesController.decide`); varaq natijani o'zi talqin qiladi: sabab
// xatosi va tarmoq xatosi — varaqda; bajarildi yoki boshqa joyda ko'rib chiqilgan (409) — yopiladi va natijani qaytaradi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';

typedef AbsenceRejectSubmit = Future<ActionResult<AbsenceNotice>> Function(String reason);

/// `null` — varaq yopildi (hech narsa yuborilmadi).
Future<ActionResult<AbsenceNotice>?> showAbsenceRejectSheet(
  BuildContext context, {
  required String name,
  required AbsenceRejectSubmit submit,
}) => showGSheet<ActionResult<AbsenceNotice>>(
  context,
  builder: (context) => AbsenceRejectSheet(name: name, submit: submit),
);

class AbsenceRejectSheet extends StatefulWidget {
  const AbsenceRejectSheet({required this.name, required this.submit, super.key});

  final String name;
  final AbsenceRejectSubmit submit;

  @override
  State<AbsenceRejectSheet> createState() => _AbsenceRejectSheetState();
}

class _AbsenceRejectSheetState extends State<AbsenceRejectSheet> {
  final _reason = TextEditingController();
  String? _reasonError;
  String? _failure;
  bool _saving = false;

  static const _reasonRequired = 'Sababni yozing.';
  static const _reasonTooLong = 'Sabab $absenceRejectReasonMaxLength belgidan oshmasin.';

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_saving) return;
    final reason = _reason.text.trim();
    if (reason.isEmpty || reason.length > absenceRejectReasonMaxLength) {
      setState(() => _reasonError = reason.isEmpty ? _reasonRequired : _reasonTooLong);
      return;
    }
    setState(() {
      _saving = true;
      _failure = null;
    });
    final result = await widget.submit(reason);
    if (!mounted) return;
    setState(() => _saving = false);
    switch (result) {
      case ActionSkipped(reason: ActionSkip.reasonRequired):
        setState(() => _reasonError = _reasonRequired);
      case ActionSkipped(reason: ActionSkip.reasonTooLong):
        setState(() => _reasonError = _reasonTooLong);
      case ActionSkipped(reason: ActionSkip.busy):
        break;
      case ActionFailed(:final failure):
        setState(() => _failure = failureText(failure));
      case ActionOutsideWindow():
        setState(() => _failure = "Bu arizani telefonda ko'rib bo'lmaydi — Maktab panelida ko'ring.");
      case ActionCancelled():
        Navigator.of(context).pop();
      case ActionDone() || ActionStale() || ActionSkipped():
        Navigator.of(context).pop(result);
    }
  }

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('Arizani rad etish', style: GText.label),
        const SizedBox(height: 4),
        WordSafeText(widget.name, key: const Key('noticeReject.name'), style: GText.h3, maxLines: large ? 2 : 1),
        const SizedBox(height: 16),
        GTextField(
          key: const Key('noticeReject.reason'),
          label: 'Sabab',
          hint: "Masalan: shifokor ma'lumotnomasini keltiring",
          helper: "Majburiy — ota-ona ilovasida ko'rinadi.",
          controller: _reason,
          multiline: true,
          maxLength: absenceRejectReasonMaxLength,
          enabled: !_saving,
          error: _reasonError,
          textCapitalization: TextCapitalization.sentences,
          onChanged: (_) {
            if (_reasonError != null) setState(() => _reasonError = null);
          },
        ),
        if (_failure case final failure?) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('noticeReject.error'), kind: GNoteKind.warn, text: failure),
        ],
        const SizedBox(height: 18),
        GButton(key: const Key('noticeReject.send'), label: 'Rad etish', loading: _saving, onPressed: _send),
        const SizedBox(height: 10),
        GButton(
          key: const Key('noticeReject.cancel'),
          label: 'Bekor qilish',
          kind: GButtonKind.ghost,
          size: GButtonSize.second,
          onPressed: _saving ? null : () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}
