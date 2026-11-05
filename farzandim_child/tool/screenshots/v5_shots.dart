// Growth v5 dizayn QA — ekranni kanvas o'lchamida (390×844) PNG'ga chizadi.
// CI'da ishlamaydi (`tool/` ichida). Kanvasdagi artboard bilan solishtirish uchun:
//
//   FLUTTER_ROOT=/opt/homebrew/share/flutter flutter test tool/screenshots/v5_shots.dart \
//     --dart-define=SHOT_OUT=/tmp/kit.png \
//     --dart-define=SHOT_PAGE=kit          # kit | today | learn | school | me
//     --dart-define=SHOT_SCROLL=0          # ixtiyoriy: pastga siljitish (px)
//     --dart-define=SHOT_LOCALE=uz --dart-define=SHOT_TEXT_SCALE=1.0
//     --dart-define=SHOT_WIDTH=390 --dart-define=SHOT_HEIGHT=844 --dart-define=SHOT_SCALE=2

import 'dart:ui' as ui;
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/growth/growth_routes.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../test/growth/g5_test_app.dart' show preloadG5Fonts;

const _out = String.fromEnvironment('SHOT_OUT', defaultValue: 'build/v5.png');
const _page = String.fromEnvironment('SHOT_PAGE', defaultValue: 'kit');
const _scroll = int.fromEnvironment('SHOT_SCROLL');
const _locale = String.fromEnvironment('SHOT_LOCALE', defaultValue: 'uz');
const _width = int.fromEnvironment('SHOT_WIDTH', defaultValue: 390);
const _height = int.fromEnvironment('SHOT_HEIGHT', defaultValue: 844);
const _scale = String.fromEnvironment('SHOT_SCALE', defaultValue: '2');
const _textScale = String.fromEnvironment('SHOT_TEXT_SCALE', defaultValue: '1');

String _location(String page) => switch (page) {
  'today' => GrowthV5Routes.today,
  'learn' => GrowthV5Routes.learn,
  'school' => GrowthV5Routes.school,
  'me' => GrowthV5Routes.me,
  _ => GrowthV5Routes.kit,
};

void main() {
  testWidgets('v5 screenshot', (tester) async {
    // flutter_test soyalarni xiralashtirmasdan chizadi (golden barqarorligi uchun);
    // qurilmadagidek ko'rinishi uchun bu yerda yoqamiz va oxirida qaytaramiz.
    debugDisableShadows = false;
    final dpr = double.parse(_scale);
    tester.view
      ..physicalSize = Size(_width * dpr, _height * dpr)
      ..devicePixelRatio = dpr;
    tester.platformDispatcher.textScaleFactorTestValue = double.parse(
      _textScale,
    );
    addTearDown(tester.view.reset);
    // ignore: invalid_use_of_visible_for_testing_member
    SharedPreferences.setMockInitialValues({});
    GoogleFonts.config.allowRuntimeFetching = false;
    await tester.runAsync(() async {
      await preloadG5Fonts();
      await EasyLocalization.ensureInitialized();
    });

    final boundary = GlobalKey();
    final router = GoRouter(
      initialLocation: _location(_page),
      routes: buildGrowthV5Routes(),
    );
    final app = EasyLocalization(
      supportedLocales: const [Locale('uz'), Locale('ru'), Locale('en')],
      path: 'assets/translations',
      fallbackLocale: const Locale('uz'),
      startLocale: Locale(_locale),
      child: ProviderScope(
        child: Builder(
          builder: (context) => MaterialApp.router(
            debugShowCheckedModeBanner: false,
            theme: ThemeData(brightness: Brightness.dark, useMaterial3: true),
            locale: context.locale,
            supportedLocales: context.supportedLocales,
            localizationsDelegates: context.localizationDelegates,
            routerConfig: router,
          ),
        ),
      ),
    );

    await tester.runAsync(() async {
      await tester.pumpWidget(RepaintBoundary(key: boundary, child: app));
      for (var i = 0; i < 6; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 150));
        await tester.pump();
      }
      await GoogleFonts.pendingFonts();
    });
    await tester.pump(const Duration(milliseconds: 400));
    if (_scroll > 0) {
      await tester.drag(
        find.byType(Scrollable).first,
        Offset(0, -_scroll.toDouble()),
      );
      await tester.pump(const Duration(milliseconds: 800));
    }

    await tester.runAsync(() async {
      final render =
          boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await render.toImage(pixelRatio: dpr);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      File(_out)
        ..createSync(recursive: true)
        ..writeAsBytesSync(bytes!.buffer.asUint8List());
    });
    // Test tugashidan oldin qaytariladi (aks holda flutter_test xato beradi).
    debugDisableShadows = true;
    expect(File(_out).existsSync(), isTrue);
  });
}
