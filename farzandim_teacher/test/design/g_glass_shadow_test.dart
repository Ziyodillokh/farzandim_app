// Karta soyasi keshdan (o'lcham bo'yicha bir marta chizilgan rasm) chiziladi — natija to'g'ridan-to'g'ri chizish (blur +
// shakl tashqarisiga qirqim) bilan piksellari bir xil bo'lishi kerak.

import 'dart:typed_data';

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

const _cardSize = Size(300, 120);
const _canvas = Size(420, 260);

/// Karta tashqarisiga aniq chiqadigan xira soya (kesh yo'lidan o'tadi; joylashuv va masshtab tekshiriladi).
const _shadows = [BoxShadow(color: Color(0xD9000000), offset: Offset(0, 30), spreadRadius: 6, blurRadius: 8)];

/// Taqqoslash uchun: soyani har chizishda to'g'ridan-to'g'ri (oldingi usul).
class _DirectShadow extends CustomPainter {
  const _DirectShadow();

  @override
  void paint(Canvas canvas, Size size) {
    final shape = BorderRadius.circular(GRadius.card).toRRect(Offset.zero & size);
    canvas
      ..save()
      ..clipPath(
        Path()
          ..fillType = PathFillType.evenOdd
          ..addRect((Offset.zero & size).inflate(160))
          ..addRRect(shape),
      );
    for (final shadow in _shadows) {
      canvas.drawRRect(shape.shift(shadow.offset).inflate(shadow.spreadRadius), shadow.toPaint());
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_DirectShadow oldDelegate) => false;
}

Widget _frame(Widget shadowed) => Directionality(
  textDirection: TextDirection.ltr,
  child: Center(
    child: RepaintBoundary(
      key: const Key('frame'),
      child: SizedBox.fromSize(
        size: _canvas,
        child: ColoredBox(
          color: const Color(0xFF3A5BA8),
          child: Center(
            child: SizedBox.fromSize(size: _cardSize, child: shadowed),
          ),
        ),
      ),
    ),
  ),
);

Future<Uint8List> _pixels(WidgetTester tester) async {
  final boundary = tester.renderObject<RenderRepaintBoundary>(find.byKey(const Key('frame')));
  final image = await tester.runAsync(() => boundary.toImage(pixelRatio: 2));
  final data = await tester.runAsync(() => image!.toByteData());
  image!.dispose();
  return data!.buffer.asUint8List();
}

void main() {
  testWidgets("keshlangan soya to'g'ridan-to'g'ri chizilgan soya bilan bir xil", (tester) async {
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _frame(
        GOuterShadow(
          borderRadius: BorderRadius.circular(GRadius.card),
          shadows: _shadows,
          child: const SizedBox.expand(),
        ),
      ),
    );
    final cached = await _pixels(tester);

    await tester.pumpWidget(_frame(const CustomPaint(painter: _DirectShadow(), child: SizedBox.expand())));
    final direct = await _pixels(tester);

    expect(cached.length, direct.length);
    var maxDiff = 0;
    var shaded = 0;
    for (var i = 0; i < cached.length; i++) {
      final diff = (cached[i] - direct[i]).abs();
      if (diff > maxDiff) maxDiff = diff;
    }
    // Soya haqiqatan chizilgan: fon rangidan qoraygan piksellar bor.
    for (var i = 0; i < direct.length; i += 4) {
      if (direct[i + 2] < 0xA8 - 8) shaded++;
    }
    expect(shaded, greaterThan(1000), reason: "soya ko'rinadi");
    expect(maxDiff, lessThanOrEqualTo(3), reason: "kesh va to'g'ridan-to'g'ri chizish farqi");
  });

  testWidgets('fokus halqasi (xirasiz) keshsiz chiziladi va ishlaydi', (tester) async {
    await tester.pumpWidget(
      _frame(
        GOuterShadow(
          borderRadius: BorderRadius.circular(GRadius.field),
          shadows: GOuterShadow.ring(GColors.focusRing),
          child: const SizedBox.expand(),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
  });
}
