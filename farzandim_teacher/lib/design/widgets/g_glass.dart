// Shisha yuza (`.g`) va ajratilgan karta (`.feat`).
//
// Unumdorlik qarori: kanvasdagi backdrop-filter blur kartalarda ishlatilmaydi.
// Fon faqat yumshoq orblardan iborat, shuning uchun yarim shaffof to'q fill +
// och qatlam + gradient halqa vizual jihatdan bir xil natija beradi, arzon
// Android qurilmalarda esa har karta uchun blur qatlami kadrlarni tushiradi.

import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:farzandim_teacher/design/tokens.dart';
import 'package:flutter/widgets.dart';

enum GGlassKind { plain, feat }

class GGlass extends StatelessWidget {
  const GGlass({
    required this.child,
    super.key,
    this.kind = GGlassKind.plain,
    this.radius = GRadius.card,
    this.padding = const EdgeInsets.all(GSpace.cardPad),
    this.glowHue,
    this.shadow = true,
  });

  final Widget child;
  final GGlassKind kind;
  final double radius;
  final EdgeInsetsGeometry padding;

  /// `feat` kartaning yuqori o'ng burchagidagi rangli nur (standart: ko'k).
  final GHue? glowHue;
  final bool shadow;

  @override
  Widget build(BuildContext context) {
    final isFeat = kind == GGlassKind.feat;
    final borderRadius = BorderRadius.circular(radius);
    final glow = (glowHue ?? GHue.blue).base;
    final card = DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        color: isFeat ? GColors.featFill : GColors.glassFill,
      ),
      child: CustomPaint(
        foregroundPainter: GRingPainter(
          radius: radius,
          gradient: isFeat ? GEffects.featRing : GEffects.glassRing,
        ),
        child: ClipRRect(
          borderRadius: borderRadius,
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: GEffects.glassSheen,
              borderRadius: borderRadius,
            ),
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: isFeat
                    ? RadialGradient(
                        center: Alignment.topRight,
                        radius: 1.1,
                        colors: [
                          glow.withValues(alpha: .20),
                          glow.withValues(alpha: 0),
                        ],
                        stops: const [0, .7],
                      )
                    : null,
              ),
              child: Padding(padding: padding, child: child),
            ),
          ),
        ),
      ),
    );
    if (!shadow) return card;
    return GOuterShadow(
      borderRadius: borderRadius,
      shadows: GEffects.glassShadow,
      child: card,
    );
  }
}

/// Faqat shakl TASHQARISIGA chiziladigan soya yoki halqa.
///
/// Flutter `BoxShadow`ni butun quti ostiga chizadi; yarim shaffof shisha
/// orqali u ko'rinib, kartani qoraytiradi va fondagi orb rangini yo'qotadi
/// (CSS'da soya faqat tashqarida). Fokus halqalari ham shu bilan chiziladi.
class GOuterShadow extends StatelessWidget {
  const GOuterShadow({
    required this.child,
    required this.borderRadius,
    required this.shadows,
    super.key,
  });

  final Widget child;
  final BorderRadius borderRadius;
  final List<BoxShadow> shadows;

  /// Fokus halqasi: tashqariga [width] px, xiralashtirilmagan.
  static List<BoxShadow> ring(Color color, {double width = 4}) => [
    BoxShadow(color: color, spreadRadius: width),
  ];

  @override
  Widget build(BuildContext context) {
    // Tuzilma doim bir xil: halqa paydo bo'lganda bola qayta yaratilmaydi
    // (aks holda fokus olgan matn maydoni klaviatura ulanishini yo'qotadi).
    return CustomPaint(
      painter: shadows.isEmpty
          ? null
          : _OuterShadowPainter(
              borderRadius,
              shadows,
              math.min(MediaQuery.devicePixelRatioOf(context), _ShadowCache.maxPixelRatio),
            ),
      child: child,
    );
  }
}

/// Soyani shakl tashqarisiga chizadi (juft-toq to'ldirilgan qirqim: katta to'rtburchak + shakl).
void _paintOuterShadow(Canvas canvas, Size size, BorderRadius borderRadius, List<BoxShadow> shadows) {
  final rect = Offset.zero & size;
  final shape = borderRadius.toRRect(rect);
  canvas
    ..save()
    ..clipPath(
      Path()
        ..fillType = PathFillType.evenOdd
        ..addRect(rect.inflate(_ShadowCache.clipReach))
        ..addRRect(shape),
    );
  for (final shadow in shadows) {
    canvas.drawRRect(shape.shift(shadow.offset).inflate(shadow.spreadRadius), shadow.toPaint());
  }
  canvas.restore();
}

class _OuterShadowPainter extends CustomPainter {
  const _OuterShadowPainter(this.borderRadius, this.shadows, this.pixelRatio);

  final BorderRadius borderRadius;
  final List<BoxShadow> shadows;
  final double pixelRatio;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    // Halqa (xiralashtirilmagan) arzon — to'g'ridan-to'g'ri. Xira soya (blur + murakkab qirqim) esa har kadrda GPU ni
    // band qiladi: o'lcham bo'yicha bir marta rasmga chiziladi va keyin tayyor rasm qo'yiladi (piksellar bir xil).
    if (!shadows.any((shadow) => shadow.blurRadius > 0)) {
      _paintOuterShadow(canvas, size, borderRadius, shadows);
      return;
    }
    _drawAround(canvas, _ShadowCache.shot(size, borderRadius, shadows, pixelRatio), size);
  }

  /// Rasmning karta ichidagi qismi (soya u yerda qirqilgan — bo'sh) chizilmaydi: to'rt tasma — tepa va past (burchaklar
  /// bilan), chap va o'ng. Chegaralar rasm pikseliga tekislangan — tasmalar orasida chok bo'lmaydi.
  void _drawAround(Canvas canvas, _Shot shot, Size size) {
    final image = shot.image;
    final bounds = shot.bounds;
    final corner = [
      borderRadius.topLeft,
      borderRadius.topRight,
      borderRadius.bottomLeft,
      borderRadius.bottomRight,
    ].fold<double>(0, (reach, radius) => math.max(reach, math.max(radius.x, radius.y)));
    int column(double x, {required bool up}) {
      final pixel = (x - bounds.left) * pixelRatio;
      return (up ? pixel.ceil() : pixel.floor()).clamp(0, image.width);
    }

    int row(double y, {required bool up}) {
      final pixel = (y - bounds.top) * pixelRatio;
      return (up ? pixel.ceil() : pixel.floor()).clamp(0, image.height);
    }

    final paint = Paint()..filterQuality = FilterQuality.low;
    void part(int left, int top, int right, int bottom) {
      if (right <= left || bottom <= top) return;
      canvas.drawImageRect(
        image,
        Rect.fromLTRB(left.toDouble(), top.toDouble(), right.toDouble(), bottom.toDouble()),
        Rect.fromLTRB(
          bounds.left + left / pixelRatio,
          bounds.top + top / pixelRatio,
          bounds.left + right / pixelRatio,
          bounds.top + bottom / pixelRatio,
        ),
        paint,
      );
    }

    final top = row(corner, up: true);
    final bottom = row(size.height - corner, up: false);
    final left = column(0, up: true);
    final right = column(size.width, up: false);
    if (top >= bottom || left >= right) {
      part(0, 0, image.width, image.height);
      return;
    }
    part(0, 0, image.width, top);
    part(0, bottom, image.width, image.height);
    part(0, top, left, bottom);
    part(right, top, image.width, bottom);
  }

  @override
  bool shouldRepaint(_OuterShadowPainter old) =>
      old.borderRadius != borderRadius || old.shadows != shadows || old.pixelRatio != pixelRatio;
}

typedef _ShadowKey = (Size, BorderRadius, List<BoxShadow>, double);
typedef _Shot = ({ui.Image image, Rect bounds});

/// Tayyor soya rasmlari (oxirgi ishlatilganlari). Kartalar o'lchami barqaror — ro'yxatdagi kartalar bitta-ikkita rasmni
/// bo'lishadi.
abstract final class _ShadowCache {
  /// Soya yumshoq: 2× dan yuqori aniqlik ko'rinmaydi, xotira esa tejaladi.
  static const maxPixelRatio = 2.0;

  /// Qirqim chegarasi (soya shundan uzoqqa chiqmaydi).
  static const clipReach = 160.0;

  static const _capacity = 24;
  static const _blurReach = 2.5;
  static final _shots = <_ShadowKey, _Shot>{};

  static _Shot shot(
    Size size,
    BorderRadius borderRadius,
    List<BoxShadow> shadows,
    double pixelRatio,
  ) {
    final key = (size, borderRadius, shadows, pixelRatio);
    final cached = _shots.remove(key);
    if (cached != null) return _shots[key] = cached;

    final bounds = _bounds(size, shadows);
    final width = math.max(1, (bounds.width * pixelRatio).ceil());
    final height = math.max(1, (bounds.height * pixelRatio).ceil());
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)
      ..scale(pixelRatio)
      ..translate(-bounds.left, -bounds.top);
    _paintOuterShadow(canvas, size, borderRadius, shadows);
    final picture = recorder.endRecording();
    final image = picture.toImageSync(width, height);
    picture.dispose();

    if (_shots.length >= _capacity) _shots.remove(_shots.keys.first)?.image.dispose();
    return _shots[key] = (
      image: image,
      bounds: Rect.fromLTWH(bounds.left, bounds.top, width / pixelRatio, height / pixelRatio),
    );
  }

  /// Soya yetib boradigan joy: har soya uchun siljish, yoyilish va 2,5σ xiralik (undan narida soya < 1 % — ko'rinmaydi,
  /// chizish maydoni esa kichrayadi); qirqim chegarasidan oshmaydi.
  static Rect _bounds(Size size, List<BoxShadow> shadows) {
    final card = Offset.zero & size;
    var bounds = card;
    for (final shadow in shadows) {
      bounds = bounds.expandToInclude(
        card.shift(shadow.offset).inflate(shadow.spreadRadius + shadow.blurSigma * _blurReach),
      );
    }
    final clipped = bounds.intersect(card.inflate(clipReach));
    return Rect.fromLTRB(
      clipped.left.floorToDouble(),
      clipped.top.floorToDouble(),
      clipped.right.ceilToDouble(),
      clipped.bottom.ceilToDouble(),
    );
  }
}

/// 1px gradient halqa (kanvasdagi maskalangan `::before`).
class GRingPainter extends CustomPainter {
  const GRingPainter({
    required this.radius,
    required this.gradient,
    this.width = 1,
  });

  final double radius;
  final Gradient gradient;
  final double width;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..shader = gradient.createShader(rect);
    final inset = width / 2;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        rect.deflate(inset),
        Radius.circular(radius - inset),
      ),
      paint,
    );
  }

  @override
  bool shouldRepaint(GRingPainter old) => old.radius != radius || old.gradient != gradient || old.width != width;
}

/// Ichki chegara (CSS `inset 0 0 0 1px`) — tile, chip va eslatmalar uchun.
class GInsetBorder extends StatelessWidget {
  const GInsetBorder({
    required this.child,
    required this.color,
    required this.radius,
    super.key,
    this.fill,
    this.gradient,
    this.width = 1,
  });

  final Widget child;
  final Color color;
  final double radius;
  final Color? fill;
  final Gradient? gradient;
  final double width;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: gradient == null ? fill : null,
        gradient: gradientOver(gradient, fill),
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(
          color: color,
          width: width,
        ),
      ),
      child: child,
    );
  }
}
