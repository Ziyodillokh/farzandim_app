import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

const _labels = ['Bugun', 'Xabarlar', 'Uy ishi', 'Sinflarim'];

Future<void> _pumpTabBar(WidgetTester tester, double scale) async {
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
              items: [for (final label in _labels) GTabItem(label: label, icon: GIcons.house)],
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
  }
}
