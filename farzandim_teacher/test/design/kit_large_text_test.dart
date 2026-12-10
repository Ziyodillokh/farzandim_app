import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

/// Dizayn to'plami katta shriftda (2.0): matn so'z o'rtasidan bo'linmaydi, son yolg'iz qolmaydi.
void main() {
  const scaler = TextScaler.linear(2);

  Future<void> pumpScaled(WidgetTester tester, Widget child, {double width = 320}) => tester.pumpWidget(
    MediaQuery(
      data: const MediaQueryData(textScaler: scaler),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Align(
          alignment: Alignment.topLeft,
          child: SizedBox(width: width, child: child),
        ),
      ),
    ),
  );

  RenderParagraph paragraphOf(WidgetTester tester, Finder text) => tester.renderObject<RenderParagraph>(text);

  /// Matn qatorlari: har bir belgi qutisining yuqori chegarasi bo'yicha.
  Set<double> lineTops(RenderParagraph paragraph, String text) => {
    for (final box in paragraph.getBoxesForSelection(TextSelection(baseOffset: 0, extentOffset: text.length)))
      box.top.roundToDouble(),
  };

  double widthOf(String text) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: GText.label),
      textDirection: TextDirection.ltr,
      textScaler: scaler,
    )..layout();
    final width = painter.width;
    painter.dispose();
    return width;
  }

  group('GAvatar', () {
    testWidgets('bosh harflar bitta qatorda va doira ichida', (tester) async {
      await pumpScaled(tester, const Center(child: GAvatar(initials: 'AM', size: 36)));

      final initials = find.text('AM');
      expect(lineTops(paragraphOf(tester, initials), 'AM'), hasLength(1));
      final circle = tester.getRect(find.byType(GAvatar));
      final text = tester.getRect(initials);
      expect(circle.contains(text.topLeft) && circle.contains(text.bottomRight), isTrue);
      expect(tester.takeException(), isNull);
    });

    testWidgets("oddiy o'lchamda bosh harflar kichraymaydi", (tester) async {
      await tester.pumpWidget(
        const Directionality(
          textDirection: TextDirection.ltr,
          child: Center(child: GAvatar(initials: 'KA')),
        ),
      );

      final initials = find.text('KA');
      expect(tester.getRect(initials).size, tester.renderObject<RenderBox>(initials).size);
    });
  });

  group('GSection', () {
    testWidgets("son oxirgi so'z bilan bir qatorda — yolg'iz qolmaydi", (tester) async {
      final section = GSection(title: titleWithCount('Eshikdan kirmaganlar', 2), child: const SizedBox());
      final title = titleWithCount('Eshikdan kirmaganlar', 2).toUpperCase();
      // Avval shrift yuklanib bo'lsin — o'lchov va chizish bir xil shriftda.
      await pumpScaled(tester, section);
      await tester.runAsync(GoogleFonts.pendingFonts);
      // Kenglik: «ESHIKDAN KIRMAGANLAR» sig'adi, «· 2» bilan sig'maydi (7_large_text.png dagi holat).
      final width = (widthOf('ESHIKDAN KIRMAGANLAR') + widthOf(title)) / 2;
      await pumpScaled(tester, section, width: width);

      final paragraph = paragraphOf(tester, find.text(title));
      final lastWord = title.indexOf('KIRMAGANLAR');
      Rect boxAt(int offset) =>
          paragraph.getBoxesForSelection(TextSelection(baseOffset: offset, extentOffset: offset + 1)).single.toRect();
      expect(lineTops(paragraph, title), hasLength(2));
      expect(boxAt(title.length - 1).top, boxAt(lastWord).top);
      expect(tester.takeException(), isNull);
    });

    testWidgets("juda uzun sarlavha — ko'pi bilan 2 qator, ellipsis", (tester) async {
      const long = "Bu sarlavha juda uzun bo'lib ketgan va katta shriftda bir necha qatorga tushadi";
      await pumpScaled(tester, const GSection(title: long, child: SizedBox()));

      final text = tester.widget<Text>(find.text(long.toUpperCase()));
      expect(text.maxLines, 2);
      expect(text.overflow, TextOverflow.ellipsis);
      expect(paragraphOf(tester, find.text(long.toUpperCase())).didExceedMaxLines, isTrue);
    });
  });
  group('GTopBar', () {
    Widget bar(String title) => GTopBar(
      title: title,
      leading: GTopBar.back(label: 'Orqaga', onPressed: () {}),
    );

    testWidgets("bitta uzun so'z sig'masa — so'z o'rtasidan uzilmaydi, shrift kichrayadi", (tester) async {
      await pumpScaled(tester, bar('Favqulodda'));
      await tester.runAsync(GoogleFonts.pendingFonts);
      await pumpScaled(tester, bar('Favqulodda'));

      final paragraph = paragraphOf(tester, find.text('Favqulodda'));
      expect(lineTops(paragraph, 'Favqulodda'), hasLength(1));
      expect(tester.widget<Text>(find.text('Favqulodda')).style!.fontSize, lessThan(GText.topTitle.fontSize!));
      expect(tester.takeException(), isNull);
    });

    testWidgets("qisqa sarlavha — o'z o'lchamida", (tester) async {
      await pumpScaled(tester, bar('Xabar'));
      expect(tester.widget<Text>(find.text('Xabar')).style!.fontSize, GText.topTitle.fontSize);
    });
  });
}
