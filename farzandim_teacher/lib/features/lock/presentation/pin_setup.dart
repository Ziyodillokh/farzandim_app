// PIN o'rnatish (TZ U04): ulangandan keyin birinchi marta va «PIN kodni almashtirish» da. Ikki marta kiritiladi; oson PIN
// (bir xil yoki ketma-ket raqamlar) qabul qilinmaydi. Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class PinSetupPage extends ConsumerStatefulWidget {
  const PinSetupPage({this.onCreated, super.key});

  /// PIN saqlangandan keyin (almashtirishda — sahifani yopish uchun). Birinchi o'rnatishda — qulf o'zi yopiladi.
  final VoidCallback? onCreated;

  @override
  ConsumerState<PinSetupPage> createState() => _PinSetupPageState();
}

class _PinSetupPageState extends ConsumerState<PinSetupPage> {
  String? _first;
  String? _message;

  Future<void> _entered(String pin) async {
    final first = _first;
    if (first == null) {
      setState(() {
        if (PinPolicy.isWeak(pin)) {
          _message = "Oson PIN: bir xil yoki ketma-ket raqamlar bo'lmasin.";
        } else {
          _first = pin;
          _message = null;
        }
      });
      return;
    }
    if (pin != first) {
      setState(() {
        _first = null;
        _message = 'PIN kodlar mos kelmadi. Qaytadan kiriting.';
      });
      return;
    }
    final onCreated = widget.onCreated;
    try {
      await ref.read(lockControllerProvider.notifier).createPin(pin);
    } on Object catch (error) {
      debugPrint('ustoz: pin not saved — ${error.runtimeType}');
      if (mounted) {
        setState(() {
          _first = null;
          _message = "PIN kodni saqlab bo'lmadi. Qayta urinib ko'ring.";
        });
      }
      return;
    }
    onCreated?.call();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final confirming = _first != null;
    return Scaffold(
      appBar: widget.onCreated == null ? null : AppBar(title: const Text('Yangi PIN kod')),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  confirming ? 'PIN kodni takrorlang' : "Ilova uchun PIN kod o'rnating",
                  key: const Key('pinSetup.title'),
                  style: theme.textTheme.titleLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  "${PinPolicy.length} ta raqam. Ilova har ochilganda va fonda 5 daqiqadan keyin so'raladi.",
                  style: theme.textTheme.bodyMedium,
                  textAlign: TextAlign.center,
                ),
                SizedBox(
                  height: 48,
                  child: _message == null
                      ? null
                      : Center(
                          child: Text(
                            _message!,
                            key: const Key('pinSetup.message'),
                            textAlign: TextAlign.center,
                            style: TextStyle(color: theme.colorScheme.error),
                          ),
                        ),
                ),
                PinPad(key: ValueKey(confirming), onCompleted: _entered),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
