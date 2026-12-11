// Klaviatura ochilganda fokuslangan maydon dock (pastki tugmalar) ostida qolmasligi kerak: GScreen dockni kontent ustiga
// chizadi, Flutter esa odatda maydonni ko'rinish chetidan atigi 20 px yuqoriga chiqaradi — maydon dock ortida qolardi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _keyboard = 320.0;

Widget _screen({required Widget dock, int fillers = 10}) => MaterialApp(
  home: Scaffold(
    backgroundColor: GColors.bg,
    body: GScreen(
      dock: dock,
      children: [
        for (var i = 0; i < fillers; i++) SizedBox(height: 90, child: Text('Qator $i')),
        GTextField(key: const Key('field'), label: 'Maydon', controller: TextEditingController()),
        const SizedBox(height: 40),
      ],
    ),
  ),
);

Future<void> _openKeyboard(WidgetTester tester) async {
  addTearDown(tester.view.resetViewInsets);
  tester.view.viewInsets = FakeViewPadding(bottom: _keyboard * tester.view.devicePixelRatio);
  await tester.pumpAndSettle();
}

/// Maydon pastki chetda ko'ringuncha aylantiriladi (odatdagi holat), keyin fokus va klaviatura.
Future<void> _focusAndOpenKeyboard(WidgetTester tester) async {
  await tester.scrollUntilVisible(find.byKey(const Key('field')), 120, scrollable: find.byType(Scrollable).first);
  await tester.showKeyboard(find.byKey(const Key('field')));
  await _openKeyboard(tester);
}

Rect _fieldBox(WidgetTester tester) =>
    tester.getRect(find.descendant(of: find.byKey(const Key('field')), matching: find.byType(EditableText)));

void main() {
  testWidgets("fokuslangan maydon klaviatura ustidagi dock'dan yuqorida ko'rinadi", (tester) async {
    await tester.pumpWidget(
      _screen(
        dock: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            GButton(label: 'Yuborish', onPressed: () {}),
            GLink(label: "Boshqa yo'l", onPressed: () {}),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();

    await _focusAndOpenKeyboard(tester);

    final screenHeight = tester.view.physicalSize.height / tester.view.devicePixelRatio;
    final dockTop = tester.getRect(find.byType(GDock)).top;
    expect(dockTop, lessThan(screenHeight - _keyboard), reason: 'dock klaviatura ustida');
    expect(_fieldBox(tester).bottom, lessThanOrEqualTo(dockTop), reason: 'maydon dock ortida qolmaydi');
    expect(_fieldBox(tester).top, greaterThanOrEqualTo(0));
  });

  testWidgets("dock baland (xato izohi bilan) — maydon baribir ko'rinadi", (tester) async {
    await tester.pumpWidget(
      _screen(
        fillers: 14,
        dock: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const GNote(
              text: "Maktab kodi, login yoki parol noto'g'ri. Tekshirib, qayta urinib ko'ring.",
              kind: GNoteKind.warn,
            ),
            const SizedBox(height: 10),
            GButton(label: 'Kirish', onPressed: () {}),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();

    await _focusAndOpenKeyboard(tester);

    expect(_fieldBox(tester).bottom, lessThanOrEqualTo(tester.getRect(find.byType(GDock)).top));
  });
}
