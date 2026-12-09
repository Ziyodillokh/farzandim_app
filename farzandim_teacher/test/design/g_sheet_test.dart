import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('baland varaq (klaviatura ochiq) holat qatori ostiga kirmaydi', (tester) async {
    // Holat qatori 40 px (mantiqiy), klaviatura 300 px.
    tester.view.padding = const FakeViewPadding(top: 120);
    tester.view.viewInsets = const FakeViewPadding(bottom: 900);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => showGSheet<void>(
                  context,
                  builder: (_) => const SizedBox(key: Key('sheet.content'), height: 2000),
                ),
                child: const Text('ochish'),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('ochish'));
    await tester.pumpAndSettle();

    final statusBar = tester.view.padding.top / tester.view.devicePixelRatio;
    expect(tester.getTopLeft(find.byKey(const Key('sheet.content'))).dy, greaterThanOrEqualTo(statusBar));
  });
}
