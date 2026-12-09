// Holatni tuzatish varag'i (E18, U30): yangi holat va sabab (majburiy, ≤ 200 belgi — tuzatish tarixida saqlanadi).
// Yuborishni chaqiruvchi beradi (bugun — `ClassDayController.mark`, o'tgan kun — `CorrectionController.submit`);
// varaq natijani o'zi talqin qiladi: sabab xatosi va tarmoq xatosi — varaqda, telefon muddatidan tashqari — panelga
// yo'naltiradi; bajarildi yoki oraliqda o'zgargan (409) bo'lsa — yopiladi va natijani qaytaradi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/mark_buttons.dart';
import 'package:flutter/material.dart';

typedef CorrectionSubmit = Future<ActionResult<AttendanceRecord>> Function(AttendanceStatus status, String reason);

/// `null` — xodim varaqni yopdi (hech narsa yuborilmadi yoki qayta tasdiq bekor qilindi).
Future<ActionResult<AttendanceRecord>?> showCorrectionSheet(
  BuildContext context, {
  required String name,
  required AttendanceStatus? current,
  required String currentDetail,
  required CorrectionSubmit submit,
}) => showGSheet<ActionResult<AttendanceRecord>>(
  context,
  builder: (context) => CorrectionSheet(name: name, current: current, currentDetail: currentDetail, submit: submit),
);

class CorrectionSheet extends StatefulWidget {
  const CorrectionSheet({
    required this.name,
    required this.current,
    required this.currentDetail,
    required this.submit,
    super.key,
  });

  final String name;

  /// Hozirgi holat; `null` — hali belgilanmagan.
  final AttendanceStatus? current;

  /// «Kirdi 07:48», «09.12.2026».
  final String currentDetail;
  final CorrectionSubmit submit;

  @override
  State<CorrectionSheet> createState() => _CorrectionSheetState();
}

class _CorrectionSheetState extends State<CorrectionSheet> {
  final _reason = TextEditingController();
  AttendanceStatus? _status;
  String? _reasonError;
  String? _failure;
  bool _outsideWindow = false;
  bool _saving = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final status = _status;
    if (status == null || _saving) return;
    final reason = _reason.text.trim();
    final invalid = _reasonProblem(reason);
    if (invalid != null) {
      setState(() => _reasonError = invalid);
      return;
    }
    setState(() {
      _saving = true;
      _failure = null;
    });
    final result = await widget.submit(status, reason);
    if (!mounted) return;
    setState(() => _saving = false);
    switch (result) {
      case ActionSkipped(reason: ActionSkip.reasonRequired):
        setState(() => _reasonError = _reasonRequired);
      case ActionSkipped(reason: ActionSkip.reasonTooLong):
        setState(() => _reasonError = _reasonTooLong);
      case ActionSkipped(reason: ActionSkip.busy):
        break;
      case ActionOutsideWindow():
        setState(() => _outsideWindow = true);
      case ActionFailed(:final failure):
        setState(() => _failure = failureText(failure));
      case ActionCancelled():
        Navigator.of(context).pop();
      case ActionDone() || ActionStale() || ActionSkipped():
        Navigator.of(context).pop(result);
    }
  }

  static const _reasonRequired = 'Sababni yozing.';
  static const _reasonTooLong = 'Sabab $attendanceReasonMaxLength belgidan oshmasin.';

  static String? _reasonProblem(String reason) {
    if (reason.isEmpty) return _reasonRequired;
    if (reason.length > attendanceReasonMaxLength) return _reasonTooLong;
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final current = widget.current;
    final locked = _saving || _outsideWindow;
    // Varaq o'zi aylanadi (`showGSheet`): klaviatura va katta shriftda ham ekrandan chiqib ketmaydi.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        WordSafeText(widget.name, key: const Key('correction.name'), style: GText.h3, maxLines: large ? 2 : 1),
        const SizedBox(height: 2),
        Text(
          'Hozir: ${current?.label ?? waitingLabel} · ${widget.currentDetail}',
          style: GText.caption,
          maxLines: large ? 2 : 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 16),
        Text('Yangi holat', style: GText.fieldLabel),
        const SizedBox(height: 8),
        MarkButtons(
          keyPrefix: 'correction',
          selected: _status,
          unavailable: current,
          enabled: !locked,
          onSelected: (status) => setState(() => _status = status),
        ),
        const SizedBox(height: 16),
        GTextField(
          key: const Key('correction.reason'),
          label: 'Sabab',
          hint: "Masalan: ota-onasi qo'ng'iroq qildi",
          helper: 'Majburiy — tuzatish tarixida saqlanadi.',
          controller: _reason,
          multiline: true,
          maxLength: attendanceReasonMaxLength,
          enabled: !locked,
          error: _reasonError,
          textCapitalization: TextCapitalization.sentences,
          onChanged: (_) {
            if (_reasonError != null) setState(() => _reasonError = null);
          },
        ),
        if (_outsideWindow) ...[
          const SizedBox(height: 12),
          const GNote(key: Key('correction.outside'), kind: GNoteKind.warn, text: outsideWindowText),
        ],
        if (_failure case final failure?) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('correction.error'), kind: GNoteKind.warn, text: failure),
        ],
        const SizedBox(height: 18),
        if (!_outsideWindow) ...[
          GButton(
            key: const Key('correction.save'),
            label: 'Saqlash',
            loading: _saving,
            onPressed: _status == null ? null : _save,
          ),
          const SizedBox(height: 10),
        ],
        GButton(
          key: const Key('correction.close'),
          label: _outsideWindow ? 'Yopish' : 'Bekor qilish',
          kind: GButtonKind.ghost,
          size: GButtonSize.second,
          onPressed: _saving ? null : () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}
