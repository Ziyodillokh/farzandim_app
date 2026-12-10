// O'z sokin vaqtim (TZ U41): boshlanishi va tugashi (SS:DD, tun yarmidan o'tishi mumkin) yoki oynani olib tashlash.
// Maktab sokin vaqti har doim amal qiladi — o'z oynasi unga faqat qo'shiladi. Tekshiruv server qoidasi bilan bir xil
// (`notifyPrefsInputSchema`): server rad etadigan qiymat yuborilmaydi. Saqlash shu varaqdan: xato bo'lsa varaq ochiq
// qoladi, kiritilgani saqlanadi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/profile/domain/notify_settings.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_texts.dart';
import 'package:flutter/material.dart';

/// Saqlash: `null` oyna — olib tashlash. Natija — xato matni (varaqda ko'rsatiladi) yoki `null` (saqlandi).
typedef QuietWindowSave = Future<String?> Function(QuietWindow? window);

/// Yangi oyna uchun boshlang'ich qiymat.
const QuietWindow _defaultWindow = (from: '21:00', to: '07:00');

const int _minuteStep = 5;

/// Keyingi 5 daqiqalik qiymat (55 → 00); 5 ga bo'linmaydigani (21:07) — eng yaqin yuqorisiga.
int _minuteUp(int minute) => (minute - minute % _minuteStep + _minuteStep) % 60;

/// Oldingi 5 daqiqalik qiymat (00 → 55); 5 ga bo'linmaydigani — eng yaqin pastkisiga.
int _minuteDown(int minute) => (minute % _minuteStep == 0 ? minute - _minuteStep : minute - minute % _minuteStep) % 60;

class QuietWindowSheet extends StatefulWidget {
  const QuietWindowSheet({required this.settings, required this.onSave, super.key});

  final NotifySettings settings;
  final QuietWindowSave onSave;

  @override
  State<QuietWindowSheet> createState() => _QuietWindowSheetState();
}

class _QuietWindowSheetState extends State<QuietWindowSheet> {
  late int _from;
  late int _to;
  bool _busy = false;
  String? _serverError;

  @override
  void initState() {
    super.initState();
    final settings = widget.settings;
    _from = minuteOfDay(settings.ownFrom ?? '') ?? minuteOfDay(_defaultWindow.from)!;
    _to = minuteOfDay(settings.ownTo ?? '') ?? minuteOfDay(_defaultWindow.to)!;
  }

  QuietWindow get _window => (from: hhmmOf(_from), to: hhmmOf(_to));

  void _change({int? from, int? to}) => setState(() {
    _from = from ?? _from;
    _to = to ?? _to;
    _serverError = null;
  });

  Future<void> _save(QuietWindow? window) async {
    if (_busy) return;
    if (window != null && quietWindowError(window) != null) return;
    setState(() {
      _busy = true;
      _serverError = null;
    });
    final error = await widget.onSave(window);
    if (!mounted) return;
    if (error == null) {
      Navigator.of(context).pop(true);
      return;
    }
    setState(() {
      _busy = false;
      _serverError = error;
    });
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.settings;
    final window = _window;
    final error = quietWindowError(window) ?? _serverError;
    return Column(
      key: const Key('quiet.sheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text("O'z sokin vaqtim", style: GText.h2),
        const SizedBox(height: 8),
        GNote(
          key: const Key('quiet.schoolNote'),
          text:
              'Maktab sokin vaqti (${schoolQuietText(settings)}) har doim amal qiladi. '
              "O'z oynangiz unga faqat qo'shiladi — qisqartira olmaydi.",
        ),
        const SizedBox(height: 16),
        _TimeField(
          keyPrefix: 'quiet.from',
          label: 'Boshlanishi',
          minute: _from,
          onChanged: (value) => _change(from: value),
        ),
        const SizedBox(height: 12),
        _TimeField(
          keyPrefix: 'quiet.to',
          label: 'Tugashi',
          minute: _to,
          onChanged: (value) => _change(to: value),
        ),
        const SizedBox(height: 12),
        Text(
          quietRangeText(window),
          key: const Key('quiet.range'),
          style: GText.onest(14, weight: FontWeight.w600, color: GColors.textBody),
        ),
        if (error != null) ...[
          const SizedBox(height: 10),
          GNote(key: const Key('quiet.error'), kind: GNoteKind.warn, text: error),
        ],
        const SizedBox(height: 18),
        GButton(
          key: const Key('quiet.save'),
          label: 'Saqlash',
          icon: GIcons.check,
          loading: _busy,
          onPressed: _busy || quietWindowError(window) != null ? null : () => _save(window),
        ),
        if (settings.hasOwnWindow) ...[
          const SizedBox(height: 10),
          GButton(
            key: const Key('quiet.remove'),
            label: "O'chirish",
            kind: GButtonKind.ghost,
            icon: GIcons.trash,
            onPressed: _busy ? null : () => _save(null),
          ),
        ],
        const SizedBox(height: 10),
        GButton(
          key: const Key('quiet.cancel'),
          label: 'Bekor qilish',
          kind: GButtonKind.ghost,
          size: GButtonSize.second,
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
        ),
      ],
    );
  }
}

/// «Boshlanishi»: soat va daqiqa (5 daqiqalab), har ikkisi aylanadi (23 → 00).
class _TimeField extends StatelessWidget {
  const _TimeField({required this.keyPrefix, required this.label, required this.minute, required this.onChanged});

  final String keyPrefix;
  final String label;
  final int minute;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final hour = minute ~/ 60;
    final rest = minute % 60;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: GText.fieldLabel),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: _ClockPart(
                keyPrefix: '$keyPrefix.hour',
                value: hour,
                semantic: '$label, soat',
                onUp: () => onChanged(((hour + 1) % 24) * 60 + rest),
                onDown: () => onChanged(((hour + 23) % 24) * 60 + rest),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Text(':', style: GText.display(18)),
            ),
            Expanded(
              child: _ClockPart(
                keyPrefix: '$keyPrefix.minute',
                value: rest,
                semantic: '$label, daqiqa',
                onUp: () => onChanged(hour * 60 + _minuteUp(rest)),
                onDown: () => onChanged(hour * 60 + _minuteDown(rest)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Ikki xonali qiymat va −/+ tugmalari (GStepper ko'rinishida).
class _ClockPart extends StatelessWidget {
  const _ClockPart({
    required this.keyPrefix,
    required this.value,
    required this.semantic,
    required this.onUp,
    required this.onDown,
  });

  final String keyPrefix;
  final int value;
  final String semantic;
  final VoidCallback onUp;
  final VoidCallback onDown;

  @override
  Widget build(BuildContext context) {
    final text = value.toString().padLeft(2, '0');
    return Container(
      constraints: const BoxConstraints(minHeight: 54),
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: GColors.fieldFill,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0x14FFFFFF)),
      ),
      child: Row(
        children: [
          _StepButton(key: Key('$keyPrefix.down'), icon: GIcons.minus, label: '$semantic — kamaytirish', onTap: onDown),
          Expanded(
            child: Semantics(
              label: '$semantic $text',
              liveRegion: true,
              excludeSemantics: true,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(text, key: Key(keyPrefix), maxLines: 1, softWrap: false, style: GText.display(18)),
              ),
            ),
          ),
          _StepButton(key: Key('$keyPrefix.up'), icon: GIcons.plus, label: '$semantic — oshirish', onTap: onUp),
        ],
      ),
    );
  }
}

class _StepButton extends StatelessWidget {
  const _StepButton({required this.icon, required this.label, required this.onTap, super.key});

  final GIconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    semanticLabel: label,
    haptic: true,
    child: Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(GRadius.segment),
        color: const Color(0x12FFFFFF),
      ),
      alignment: Alignment.center,
      child: GIcon(icon, size: 18, secondaryOpacity: 0, color: GColors.text),
    ),
  );
}
