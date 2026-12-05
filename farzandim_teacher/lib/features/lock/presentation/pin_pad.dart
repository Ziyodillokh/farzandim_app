// 6 xonali PIN klaviaturasi (TZ U04, E05): tizim klaviaturasi emas — PIN klaviatura lug'atiga va avtoto'ldirishga
// tushmaydi. Oltinchi raqamdan keyin `onCompleted` chaqiriladi; u tugaguncha klaviatura yopiq, keyin tozalanadi.
// Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:flutter/material.dart';

class PinPad extends StatefulWidget {
  const PinPad({required this.onCompleted, super.key});

  final Future<void> Function(String pin) onCompleted;

  @override
  State<PinPad> createState() => _PinPadState();
}

class _PinPadState extends State<PinPad> {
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
    final scheme = Theme.of(context).colorScheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          label: '${PinPolicy.length} tadan ${_entered.length} ta raqam kiritildi',
          child: Row(
            key: const Key('pin.dots'),
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 0; i < PinPolicy.length; i++)
                Container(
                  width: 14,
                  height: 14,
                  margin: const EdgeInsets.symmetric(horizontal: 8),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: i < _entered.length ? scheme.primary : Colors.transparent,
                    border: Border.all(color: scheme.outline),
                  ),
                ),
            ],
          ),
        ),
        SizedBox(height: 32, child: _submitting ? const Center(child: LinearProgressIndicator()) : null),
        for (final row in const [
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['', '0', '<'],
        ])
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [for (final key in row) _key(key)],
          ),
      ],
    );
  }

  Widget _key(String key) {
    final isBackspace = key == '<';
    // Bo'sh katak ham tugma bilan bir xil o'lchamda — pastki qatordagi «0» ustun bo'yicha tekis turadi.
    return Padding(
      padding: const EdgeInsets.all(6),
      child: SizedBox.square(
        dimension: 76,
        child: key.isEmpty
            ? null
            : TextButton(
                key: Key(isBackspace ? 'pin.backspace' : 'pin.$key'),
                style: TextButton.styleFrom(shape: const CircleBorder()),
                onPressed: _submitting ? null : (isBackspace ? _backspace : () => _press(key)),
                child: isBackspace
                    ? const Icon(Icons.backspace_outlined, semanticLabel: "O'chirish")
                    : Text(key, style: Theme.of(context).textTheme.headlineSmall),
              ),
      ),
    );
  }
}
