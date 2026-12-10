// Chek rasmi (D16 «ko'rish»): backend orqali, token bilan yuklanadi (`GET .../verifications/:id/receipt`) — saqlash
// havolasi ishlatilmaydi (prod'da imzoli MinIO havolalari ishlamaydi). Barmoq bilan kattalashtiriladi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Rasm sahifasini ochadi (joriy navigator ustida, to'liq ekran).
Future<void> openReceipt(BuildContext context, {required String verificationId, required String guardianName}) =>
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => ReceiptPage(verificationId: verificationId, guardianName: guardianName),
      ),
    );

class ReceiptPage extends ConsumerWidget {
  const ReceiptPage({required this.verificationId, required this.guardianName, super.key});

  final String verificationId;
  final String guardianName;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final receipt = ref.watch(receiptProvider(verificationId));
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        top: GTopBar(
          title: 'Chek rasmi',
          subtitle: guardianName.isEmpty ? null : guardianName,
          leading: GTopBar.back(label: 'Orqaga', onPressed: () => Navigator.of(context).maybePop()),
        ),
        body: switch (receipt) {
          AsyncData(:final value) => ClipRRect(
            key: const Key('receipt.image'),
            borderRadius: BorderRadius.circular(GRadius.card),
            child: InteractiveViewer(
              maxScale: 5,
              child: Center(
                child: Image.memory(
                  value,
                  fit: BoxFit.contain,
                  gaplessPlayback: true,
                  semanticLabel: "Ota-ona yuborgan to'lov cheki",
                  errorBuilder: (context, error, stack) => const _ReceiptNote(
                    key: Key('receipt.broken'),
                    text: "Rasmni ochib bo'lmadi — fayl buzilgan yoki rasm emas.",
                  ),
                ),
              ),
            ),
          ),
          AsyncError(:final error) => _ReceiptNote(
            key: const Key('receipt.error'),
            text: error is ApiFailure ? failureText(error) : "Chek rasmini yuklab bo'lmadi.",
            onRetry: () => ref.invalidate(receiptProvider(verificationId)),
          ),
          _ => const Center(child: CircularProgressIndicator()),
        },
      ),
    );
  }
}

class _ReceiptNote extends StatelessWidget {
  const _ReceiptNote({required this.text, super.key, this.onRetry});

  final String text;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.topCenter,
    child: GNote(
      kind: GNoteKind.warn,
      icon: GIcons.imageSquare,
      text: text,
      action: onRetry == null
          ? null
          : Padding(
              padding: const EdgeInsets.only(top: 6),
              child: GLink(
                key: const Key('receipt.retry'),
                label: 'Qayta urinish',
                icon: GIcons.arrowCounterClockwise,
                onPressed: onRetry,
              ),
            ),
    ),
  );
}
