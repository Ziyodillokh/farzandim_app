// PIN o'rnatish (TZ U04, dizayn E03·b): ulangandan keyin birinchi marta va «PIN kodni almashtirish» da. Ikki marta
// kiritiladi; oson PIN (bir xil yoki ketma-ket raqamlar) qabul qilinmaydi.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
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
    final confirming = _first != null;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        top: widget.onCreated == null
            ? null
            : GTopBar(
                title: 'Yangi PIN kod',
                leading: GTopBar.back(label: 'Orqaga', onPressed: () => Navigator.of(context).maybePop()),
              ),
        body: Center(
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  confirming ? 'PIN kodni takrorlang' : "Ilova uchun PIN kod o'rnating",
                  key: const Key('pinSetup.title'),
                  style: GText.h2,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  "${PinPolicy.length} ta raqam. Ilova har ochilganda va fonda 5 daqiqadan keyin so'raladi.",
                  style: GText.caption,
                  textAlign: TextAlign.center,
                ),
                PinMessage(text: _message, messageKey: const Key('pinSetup.message')),
                PinPad(key: ValueKey(confirming), onCompleted: _entered),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
