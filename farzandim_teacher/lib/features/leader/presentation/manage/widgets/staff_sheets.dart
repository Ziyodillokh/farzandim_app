// Xodim varag'idagi (D13) tasdiq varaqlari: «Vaqtincha to'xtatish» (sabab bilan — auditda), ilovadan chiqarish va yangi
// ulanish kodi (hozirgi telefon chiqadi). Tasdiqdan keyin PIN / barmoq izi (server `@StepUp`).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';

/// To'xtatish sababi uchun tayyor variantlar (maydonni to'ldiradi, tahrirlash mumkin).
const suspendReasonPresets = ["Ta'tilda", 'Kasallik', 'Ishdan ketmoqda'];

const int suspendReasonMax = 300;

/// Sabab (bo'sh emas) yoki `null` — bekor qilindi.
Future<String?> showSuspendSheet(BuildContext context, {required String name}) =>
    showGSheet<String>(context, builder: (_) => _SuspendSheet(name: name));

class _SuspendSheet extends StatefulWidget {
  const _SuspendSheet({required this.name});

  final String name;

  @override
  State<_SuspendSheet> createState() => _SuspendSheetState();
}

class _SuspendSheetState extends State<_SuspendSheet> {
  final _reason = TextEditingController();
  bool _showError = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _submit() {
    final reason = _reason.text.trim();
    if (reason.isEmpty) {
      setState(() => _showError = true);
      return;
    }
    Navigator.of(context).pop(reason);
  }

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('suspend.sheet'),
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      ManageSheetHeader(
        title: "Vaqtincha to'xtatish",
        subtitle: '${widget.name} ilovadan chiqadi va kira olmaydi. Sabab auditda saqlanadi.',
      ),
      const SizedBox(height: 14),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final (index, preset) in suspendReasonPresets.indexed)
            PickChip(
              key: Key('suspend.preset.$index'),
              label: preset,
              selected: _reason.text.trim() == preset,
              onTap: () => setState(() {
                _reason.text = preset;
                _showError = false;
              }),
            ),
        ],
      ),
      const SizedBox(height: 12),
      GTextField(
        key: const Key('suspend.reason'),
        label: 'Sabab',
        hint: "Masalan: ta'tilda, 20-dekabrgacha",
        controller: _reason,
        maxLength: suspendReasonMax,
        error: _showError && _reason.text.trim().isEmpty ? 'Sababni yozing' : null,
        textCapitalization: TextCapitalization.sentences,
        onChanged: (_) => setState(() => _showError = false),
      ),
      const SizedBox(height: 16),
      GButton(
        key: const Key('suspend.confirm'),
        label: "To'xtatish",
        icon: GIcons.prohibit,
        kind: GButtonKind.sos,
        onPressed: _submit,
      ),
      const SizedBox(height: 10),
      GButton(
        key: const Key('suspend.cancel'),
        label: 'Bekor qilish',
        kind: GButtonKind.ghost,
        onPressed: () => Navigator.of(context).pop(),
      ),
    ],
  );
}

/// Oddiy tasdiq: `true` — tasdiqlandi.
Future<bool> showStaffConfirmSheet(
  BuildContext context, {
  required String keyName,
  required String title,
  required String text,
  required String confirmLabel,
  required GIconData icon,
  bool danger = true,
}) async {
  final confirmed = await showGSheet<bool>(
    context,
    builder: (sheetContext) => Column(
      key: Key('$keyName.sheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ManageSheetHeader(title: title, subtitle: text),
        const SizedBox(height: 18),
        GButton(
          key: Key('$keyName.confirm'),
          label: confirmLabel,
          icon: icon,
          kind: danger ? GButtonKind.sos : GButtonKind.primary,
          onPressed: () => Navigator.of(sheetContext).pop(true),
        ),
        const SizedBox(height: 10),
        GButton(
          key: Key('$keyName.cancel'),
          label: 'Bekor qilish',
          kind: GButtonKind.ghost,
          onPressed: () => Navigator.of(sheetContext).pop(false),
        ),
      ],
    ),
  );
  return confirmed ?? false;
}
