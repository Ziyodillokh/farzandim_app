import 'package:farzandim_teacher/app/startup_failure.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets("ishga tushib bo'lmasa — tushuntirish va «Qayta urinish»", (tester) async {
    var retries = 0;
    await tester.pumpWidget(StartupFailureApp(onRetry: () => retries++));

    expect(find.textContaining("ishga tushirib bo'lmadi"), findsOneWidget);
    await tester.tap(find.byKey(const Key('startup.retry')));
    expect(retries, 1);
  });
}
