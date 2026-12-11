// QR skaner (TZ U01): rahbar bergan varaqdagi QR → ulanish kodi; topilgan kod bilan sahifa yopiladi va ulanish ekrani
// o'zi ulanadi. Faqat ilovaning o'z havolasi qabul qilinadi; boshqa QR — izoh, skaner davom etadi. Kameraga ruxsat
// berilmasa yoki kamera ishlamasa — tushuntirish; «Kodni qo'lda kiritish» har doim ko'rinadi.

import 'dart:async';

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/activation_code.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

/// Kamera ko'rinishi: har o'qilgan QR matni [onRaw] ga beriladi. Testlarda kamerasiz ko'rinish bilan almashtiriladi.
typedef ScannerViewBuilder = Widget Function(ValueChanged<String> onRaw);

final scannerViewProvider = Provider<ScannerViewBuilder>(
  (ref) =>
      (onRaw) => _CameraView(onRaw: onRaw),
);

/// Skanerni ochadi; topilgan kod (tekis shakl) yoki `null` (yopildi / qo'lda kiritish tanlandi).
Future<String?> scanActivationCode(BuildContext context) => Navigator.of(
  context,
).push<String>(MaterialPageRoute(fullscreenDialog: true, builder: (_) => const ScanCodePage()));

const notActivationQrText = 'Bu QR ulanish kodi emas. Rahbar bergan varaqdagi QR kodni skanerlang.';

class ScanCodePage extends ConsumerStatefulWidget {
  const ScanCodePage({super.key});

  @override
  ConsumerState<ScanCodePage> createState() => _ScanCodePageState();
}

class _ScanCodePageState extends ConsumerState<ScanCodePage> {
  bool _done = false;
  String? _hint;

  void _onRaw(String raw) {
    if (_done || !mounted) return;
    final code = parseActivationCode(raw);
    if (code == null) {
      if (_hint == null) setState(() => _hint = notActivationQrText);
      return;
    }
    _done = true;
    unawaited(HapticFeedback.mediumImpact());
    Navigator.of(context).pop(code);
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        backgroundColor: Colors.black,
        body: Stack(
          children: [
            Positioned.fill(child: ref.watch(scannerViewProvider)(_onRaw)),
            Positioned(
              left: 8,
              right: 8,
              top: media.padding.top + 8,
              child: Row(
                children: [
                  GIconButton(
                    key: const Key('scan.close'),
                    icon: GIcons.x,
                    label: 'Yopish',
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'QR kodni skanerlang',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GText.topTitle,
                    ),
                  ),
                ],
              ),
            ),
            Positioned(
              left: GSpace.screenH,
              right: GSpace.screenH,
              bottom: media.padding.bottom + 16,
              child: ConstrainedBox(
                constraints: BoxConstraints(maxHeight: media.size.height * .42),
                child: SingleChildScrollView(
                  reverse: true,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        "Rahbaringiz bergan varaqdagi QR kodni ramka ichiga to'g'rilang — ilova o'zi ulanadi.",
                        textAlign: TextAlign.center,
                        style: GText.body.copyWith(color: GColors.text),
                      ),
                      if (_hint case final hint?) ...[
                        const SizedBox(height: 12),
                        GNote(key: const Key('scan.hint'), text: hint, kind: GNoteKind.warn),
                      ],
                      const SizedBox(height: 14),
                      GButton(
                        key: const Key('scan.manual'),
                        label: "Kodni qo'lda kiritish",
                        kind: GButtonKind.ghost,
                        icon: GIcons.pencilSimpleLine,
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ramka: ekran o'rtasidan biroz yuqorida, eni ekranning ~70 % i.
Rect _frameRect(Size size) {
  final side = (size.width * .7).clamp(180.0, size.height * .42);
  return Rect.fromCenter(center: Offset(size.width / 2, size.height * .42), width: side, height: side);
}

class _CameraView extends StatefulWidget {
  const _CameraView({required this.onRaw});

  final ValueChanged<String> onRaw;

  @override
  State<_CameraView> createState() => _CameraViewState();
}

class _CameraViewState extends State<_CameraView> {
  final _controller = MobileScannerController(
    formats: const [BarcodeFormat.qrCode],
    detectionSpeed: DetectionSpeed.noDuplicates,
  );

  @override
  void dispose() {
    unawaited(_controller.dispose());
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    for (final barcode in capture.barcodes) {
      final raw = barcode.rawValue;
      if (raw != null && raw.isNotEmpty) widget.onRaw(raw);
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final frame = _frameRect(constraints.biggest);
      return Stack(
        children: [
          Positioned.fill(
            child: MobileScanner(
              controller: _controller,
              onDetect: _onDetect,
              errorBuilder: (context, error) => _CameraError(error: error),
              placeholderBuilder: (context) => const ColoredBox(color: Colors.black),
            ),
          ),
          // Kamera xatosida (ruxsat yo'q va h.k.) ramka va chiroq chizilmaydi — xato matni ramka chiziqlari ostida qolmaydi.
          Positioned.fill(
            child: ValueListenableBuilder<MobileScannerState>(
              valueListenable: _controller,
              builder: (context, state, _) => state.error != null
                  ? const SizedBox.shrink()
                  : Stack(
                      children: [
                        Positioned.fill(
                          child: IgnorePointer(child: CustomPaint(painter: _FramePainter(frame))),
                        ),
                        if (state.isRunning && state.torchState != TorchState.unavailable)
                          Positioned(
                            top: frame.bottom + 18,
                            left: 0,
                            right: 0,
                            child: Center(child: _torchButton(state.torchState)),
                          ),
                      ],
                    ),
            ),
          ),
        ],
      );
    },
  );

  Widget _torchButton(TorchState torch) => GIconButton(
    key: const Key('scan.torch'),
    icon: GIcons.lightbulb,
    label: torch == TorchState.on ? "Chiroqni o'chirish" : 'Chiroqni yoqish',
    ghost: torch != TorchState.on,
    onPressed: () => unawaited(_controller.toggleTorch()),
  );
}

class _CameraError extends StatelessWidget {
  const _CameraError({required this.error});

  final MobileScannerException error;

  @override
  Widget build(BuildContext context) {
    final text = switch (error.errorCode) {
      MobileScannerErrorCode.permissionDenied =>
        "Kameraga ruxsat berilmagan. Telefon sozlamalarida «Parvoz Employees» uchun kamerani yoqing yoki kodni qo'lda "
            'kiriting.',
      MobileScannerErrorCode.unsupported => "Bu telefonda kamera ishlamadi. Kodni qo'lda kiriting.",
      _ => "Kamerani ochib bo'lmadi. Qayta urinib ko'ring yoki kodni qo'lda kiriting.",
    };
    return ColoredBox(
      color: GColors.bg,
      // Ramka turadigan balandlikda (ekranning ~42 % i) — pastdagi «Kodni qo'lda kiritish» bilan to'qnashmaydi.
      child: Align(
        alignment: const Alignment(0, -.16),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const GTile(icon: GIcons.camera, size: 64),
              const SizedBox(height: 16),
              Text(text, key: const Key('scan.error'), textAlign: TextAlign.center, style: GText.body),
            ],
          ),
        ),
      ),
    );
  }
}

class _FramePainter extends CustomPainter {
  const _FramePainter(this.frame);

  final Rect frame;

  static const _radius = 22.0;
  static const _corner = 30.0;

  @override
  void paint(Canvas canvas, Size size) {
    final hole = RRect.fromRectAndRadius(frame, const Radius.circular(_radius));
    final dim = Path.combine(
      PathOperation.difference,
      Path()..addRect(Offset.zero & size),
      Path()..addRRect(hole),
    );
    canvas.drawPath(dim, Paint()..color = const Color(0x99000000));
    final stroke = Paint()
      ..color = GColors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    final r = frame;
    // To'rt burchak qavsi.
    for (final (corner, dx, dy) in [
      (r.topLeft, 1.0, 1.0),
      (r.topRight, -1.0, 1.0),
      (r.bottomLeft, 1.0, -1.0),
      (r.bottomRight, -1.0, -1.0),
    ]) {
      final path = Path()
        ..moveTo(corner.dx, corner.dy + dy * _corner)
        ..lineTo(corner.dx, corner.dy + dy * _radius)
        ..arcToPoint(
          Offset(corner.dx + dx * _radius, corner.dy),
          radius: const Radius.circular(_radius),
          clockwise: dx * dy > 0,
        )
        ..lineTo(corner.dx + dx * _corner, corner.dy);
      canvas.drawPath(path, stroke);
    }
  }

  @override
  bool shouldRepaint(_FramePainter oldDelegate) => oldDelegate.frame != frame;
}
