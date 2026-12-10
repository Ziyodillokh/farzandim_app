import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

const _labels = ['Bugun', 'Xabarlar', 'Uy ishi', 'Sinflarim'];
const _leaderLabels = ['Maktab', 'Davomat', 'Xabarlar', 'Boshqaruv'];

Future<void> _pumpTabBar(
  WidgetTester tester,
  double scale, {
  Map<String, int> counts = const {},
  List<String> labels = _labels,
}) async {
  // Pixel 7 o'lchami (411 dp) — tab kengligi ~93 dp.
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.625;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(size: const Size(411, 914), textScaler: TextScaler.linear(scale)),
        child: Scaffold(
          body: Align(
            alignment: Alignment.bottomCenter,
            child: GTabBar(
              items: [
                for (final label in labels) GTabItem(label: label, icon: GIcons.house, count: counts[label] ?? 0),
              ],
              currentIndex: 0,
              onSelect: (_) {},
            ),
          ),
        ),
      ),
    ),
  );
}

void main() {
  for (final scale in [1.0, 2.0, 3.1]) {
    testWidgets('tab yozuvlari ${scale}x shriftda bir qatorda va butun', (tester) async {
      await _pumpTabBar(tester, scale);

      expect(tester.takeException(), isNull);
      for (final label in _labels) {
        final paragraph = tester.renderObject<RenderParagraph>(find.text(label));
        expect(paragraph.didExceedMaxLines, isFalse, reason: '«$label» kesildi');
      }
    });

    for (final labels in [_labels, _leaderLabels]) {
      testWidgets("${labels.first}…: ${scale}x shriftda yozuvlar bir xil o'lchamda va bir-biriga tegmaydi", (
        tester,
      ) async {
        await _pumpTabBar(tester, scale, labels: labels);

        expect(tester.takeException(), isNull);
        // Ekrandagi haqiqiy balandlik (FittedBox kichraytirishi bilan): hammasi bir xil.
        final rects = [for (final label in labels) tester.getRect(find.text(label))];
        final heights = [for (final r in rects) r.height];
        final spread = heights.reduce((a, b) => a > b ? a : b) - heights.reduce((a, b) => a < b ? a : b);
        expect(spread, lessThanOrEqualTo(.5), reason: "turli o'lcham: $heights");
        for (var i = 1; i < rects.length; i++) {
          expect(rects[i].left - rects[i - 1].right, greaterThanOrEqualTo(4), reason: '«${labels[i]}» yopishdi');
        }
      });
    }

    testWidgets("nishon ${scale}x shriftda: son butun, menyu ichida, ekran o'quvchiga tab nomi bilan", (tester) async {
      final semantics = tester.ensureSemantics();
      await _pumpTabBar(tester, scale, counts: const {'Xabarlar': 7, 'Uy ishi': 120});

      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('tab.count')), findsNWidgets(2));
      final bar = tester.getRect(find.byType(GTabBar));
      for (final text in ['7', '99+']) {
        final paragraph = tester.renderObject<RenderParagraph>(find.text(text));
        expect(paragraph.didExceedMaxLines, isFalse, reason: '«$text» kesildi');
        expect(paragraph.size.height, greaterThanOrEqualTo(paragraph.getMinIntrinsicHeight(paragraph.size.width) - .5));
        final badge = tester.getRect(find.ancestor(of: find.text(text), matching: find.byKey(const Key('tab.count'))));
        expect(
          bar.contains(badge.topLeft) && bar.contains(badge.bottomRight),
          isTrue,
          reason: 'nishon menyudan chiqdi $bar $badge',
        );
      }
      expect(find.bySemanticsLabel('Xabarlar, 7 ta yangi'), findsOneWidget);
      expect(find.bySemanticsLabel('Uy ishi, 99+ ta yangi'), findsOneWidget);
      expect(find.bySemanticsLabel('Bugun'), findsOneWidget, reason: "0 — nishon yo'q");
      semantics.dispose();
    });
  }

  test("nishon yozuvi: 99 dan ko'pi — «99+»", () {
    expect(gTabCountText(1), '1');
    expect(gTabCountText(99), '99');
    expect(gTabCountText(100), '99+');
  });
}
