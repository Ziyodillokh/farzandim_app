// O'qiladigan matn tekshiruvi (egasi qoidasi): tor ekran yoki katta shriftda matn so'z o'rtasidan uzilmasin (ism
// harflari ustunga tushmasin). Ota-ona ilovasidagi yordamchining ko'chirmasi — ilova shriftlari (Onest, Unbounded) bilan.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

final _wordChar = RegExp(r'[\p{L}\p{N}]', unicode: true);

/// [paragraph] ning qatorlari — o'sha matn va sozlamalar bilan qayta joylangan `TextPainter` (vidjetli matn — `null`).
TextPainter? _linesOf(RenderParagraph paragraph) {
  var hasWidgets = false;
  paragraph.text.visitChildren((span) {
    hasWidgets = span is PlaceholderSpan;
    return !hasWidgets;
  });
  if (hasWidgets) return null;
  final wraps = paragraph.softWrap || paragraph.overflow == TextOverflow.ellipsis;
  return TextPainter(
    text: paragraph.text,
    textAlign: paragraph.textAlign,
    textDirection: paragraph.textDirection,
    textScaler: paragraph.textScaler,
    maxLines: paragraph.maxLines,
    ellipsis: paragraph.overflow == TextOverflow.ellipsis ? '…' : null,
    locale: paragraph.locale,
    strutStyle: paragraph.strutStyle,
    textWidthBasis: paragraph.textWidthBasis,
    textHeightBehavior: paragraph.textHeightBehavior,
  )..layout(maxWidth: wraps ? paragraph.size.width : double.infinity);
}

/// Qator so'z ichida boshlangan joylar (oldingi va birinchi belgi — ikkalasi ham harf yoki raqam).
List<int> midWordBreaks(RenderParagraph paragraph) {
  final painter = _linesOf(paragraph);
  if (painter == null) return const [];
  final text = paragraph.text.toPlainText();
  final breaks = <int>[];
  for (var offset = 1; offset < text.length; offset++) {
    final line = painter.getLineBoundary(TextPosition(offset: offset));
    if (line.start != offset) continue;
    if (_wordChar.hasMatch(text[offset - 1]) && _wordChar.hasMatch(text[offset])) breaks.add(offset);
  }
  painter.dispose();
  return breaks;
}

/// Ekrandagi hech bir matn so'z o'rtasidan uzilmagan.
void expectNoMidWordBreaks(WidgetTester tester) {
  for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText))) {
    expect(
      midWordBreaks(paragraph),
      isEmpty,
      reason:
          "«${paragraph.text.toPlainText()}» so'z o'rtasidan uzildi (${paragraph.size.width.toStringAsFixed(0)} px)",
    );
  }
}

/// Ekrandagi hech bir matn balandligi bo'yicha qirqilmagan (masalan, qat'iy balandlikdagi belgi ichida katta shrift).
void expectNoClippedText(WidgetTester tester) {
  for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText))) {
    final needed = paragraph.getMinIntrinsicHeight(paragraph.size.width);
    expect(
      paragraph.size.height,
      greaterThanOrEqualTo(needed - 0.5),
      reason: '«${paragraph.text.toPlainText()}» balandligi qirqildi (${paragraph.size.height.toStringAsFixed(1)} px)',
    );
  }
}

/// Ilova shriftlari `assets/google_fonts` dan — busiz test «FlutterTest» shriftida chizadi (har harf 1em keng).
Future<void> loadAppFonts() async {
  GoogleFonts.config.allowRuntimeFetching = false;
  for (final weight in [FontWeight.w400, FontWeight.w500, FontWeight.w600, FontWeight.w700]) {
    GoogleFonts.onest(fontWeight: weight);
    // Unbounded'ning faqat 500–700 vaznlari ilova ichida (sarlavhalar 600).
    if (weight != FontWeight.w400) GoogleFonts.unbounded(fontWeight: weight);
  }
  await GoogleFonts.pendingFonts();
}
