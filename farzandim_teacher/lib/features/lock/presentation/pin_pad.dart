// 6 xonali PIN klaviaturasi (TZ U04, dizayn E03·b/E05): tizim klaviaturasi emas — PIN klaviatura lug'atiga va
// avtoto'ldirishga tushmaydi. Oltinchi raqamdan keyin `onCompleted` chaqiriladi; u tugaguncha klaviatura yopiq, keyin
// tozalanadi.

import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class PinPad extends StatefulWidget {
  const PinPad({required this.onCompleted, super.key, this.leading});

  final Future<void> Function(String pin) onCompleted;

  /// Pastki chap katak (masalan barmoq izi tugmasi); bo'lmasa — bo'sh.
  final Widget? leading;

  @override
  State<PinPad> createState() => _PinPadState();
}

class _PinPadState extends State<PinPad> {
  static const _key = 72.0;
  static const _gap = 12.0;

  String _entered = '';
  bool _submitting = false;

  Future<void> _press(String digit) async {
    if (_submitting || _entered.length >= PinPolicy.length) return;
    setState(() => _entered += digit);
    if (_entered.length < PinPolicy.length) return;
    setState(() => _submitting = true);
    try {
      await widget.onCompleted(_entered);
    } finally {
      if (mounted) {
        setState(() {
          _entered = '';
          _submitting = false;
        });
      }
    }
  }

  void _backspace() {
    if (_submitting || _entered.isEmpty) return;
    setState(() => _entered = _entered.substring(0, _entered.length - 1));
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          label: '${PinPolicy.length} tadan ${_entered.length} ta raqam kiritildi',
          child: Row(
            key: const Key('pin.dots'),
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 0; i < PinPolicy.length; i++) _Dot(filled: i < _entered.length),
            ],
          ),
        ),
        SizedBox(
          height: 24,
          child: _submitting
              ? const Center(
                  child: SizedBox(
                    width: 96,
                    child: LinearProgressIndicator(
                      minHeight: 2,
                      color: GColors.link,
                      backgroundColor: Color(0x14FFFFFF),
                    ),
                  ),
                )
              : null,
        ),
        for (final row in const [
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['', '0', '<'],
        ])
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [for (final key in row) _cell(key)],
          ),
      ],
    );
  }

  // Bo'sh katak ham tugma bilan bir xil o'lchamda — pastki qatordagi «0» ustun bo'yicha tekis turadi.
  Widget _cell(String key) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: _gap, vertical: 4),
    child: SizedBox.square(
      dimension: _key,
      child: switch (key) {
        '' => widget.leading == null ? null : Center(child: widget.leading),
        '<' => GPressable(
          key: const Key('pin.backspace'),
          semanticLabel: "O'chirish",
          onTap: _submitting ? null : _backspace,
          child: const Center(
            child: GIcon(GIcons.backspace, size: 28, color: GColors.textBody),
          ),
        ),
        _ => _DigitKey(digit: key, onTap: _submitting ? null : () => _press(key)),
      },
    ),
  );
}

class _Dot extends StatelessWidget {
  const _Dot({required this.filled});

  final bool filled;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 120),
    width: 14,
    height: 14,
    margin: const EdgeInsets.symmetric(horizontal: 8),
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: filled ? GColors.text : const Color(0x00000000),
      border: Border.all(color: filled ? GColors.text : const Color(0x66FFFFFF), width: 1.5),
    ),
  );
}

/// Dumaloq shisha raqam tugmasi (dizayn E05).
class _DigitKey extends StatelessWidget {
  const _DigitKey({required this.digit, required this.onTap});

  final String digit;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    key: Key('pin.$digit'),
    semanticLabel: digit,
    pressedScale: .94,
    onTap: onTap,
    child: DecoratedBox(
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: const Color(0x0FFFFFFF),
        border: Border.all(color: const Color(0x1AFFFFFF)),
      ),
      child: Center(
        child: Text(
          digit,
          style: GText.display(28).copyWith(color: onTap == null ? GColors.textFaint : GColors.text),
        ),
      ),
    ),
  );
}
