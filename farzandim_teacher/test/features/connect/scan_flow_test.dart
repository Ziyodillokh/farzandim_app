import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/connect/scan_code_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';

/// Kamerasiz skaner: har tugma bitta «o'qilgan» QR matnini beradi.
ScannerViewBuilder _fakeScanner(List<String> reads) =>
    (onRaw) => ColoredBox(
      color: Colors.black,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final (i, raw) in reads.indexed)
              TextButton(key: Key('fake.read.$i'), onPressed: () => onRaw(raw), child: Text('QR $i')),
          ],
        ),
      ),
    );

void main() {
  Future<void> pumpApp(WidgetTester tester, FakeServer server, List<String> reads) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(fakeCore(server)),
          initialSignedInProvider.overrideWithValue(false),
          scannerViewProvider.overrideWithValue(_fakeScanner(reads)),
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

  FakeServer connectingServer() => FakeServer()
    ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
    ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()));

  String codeField(WidgetTester tester) =>
      tester.widget<GTextField>(find.byKey(const Key('connect.code'))).controller!.text;

  testWidgets("QR skanerlanadi → ilova o'zi ulanadi (kod tugmasiz yuboriladi)", (tester) async {
    final server = connectingServer();
    await pumpApp(tester, server, ['parvozustoz://activate?code=abcd-efg-hjk']);

    await tester.tap(find.byKey(const Key('connect.scan')));
    await tester.pumpAndSettle();
    expect(find.byType(ScanCodePage), findsOneWidget);

    await tester.tap(find.byKey(const Key('fake.read.0')));
    await tester.pumpAndSettle();

    expect(find.byType(HomePage), findsOneWidget);
    expect(server.lastBody('POST', '/school/auth/mobile/activate')?['code'], 'ABCD-EFG-HJK');
  });

  testWidgets("begona QR — izoh chiqadi, skaner davom etadi; keyin to'g'ri QR ulaydi", (tester) async {
    final server = connectingServer();
    await pumpApp(tester, server, ['https://example.com/menu', 'ABCDEFGHJK']);

    await tester.tap(find.byKey(const Key('connect.scan')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('fake.read.0')));
    await tester.pumpAndSettle();

    expect(find.byType(ScanCodePage), findsOneWidget);
    expect(find.text(notActivationQrText), findsOneWidget);
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);

    await tester.tap(find.byKey(const Key('fake.read.1')));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    expect(server.lastBody('POST', '/school/auth/mobile/activate')?['code'], 'ABCD-EFG-HJK');
  });

  testWidgets("«Kodni qo'lda kiritish» — skaner yopiladi, hech narsa yuborilmaydi", (tester) async {
    final server = connectingServer();
    await pumpApp(tester, server, const []);

    await tester.tap(find.byKey(const Key('connect.scan')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('scan.manual')));
    await tester.pumpAndSettle();

    expect(find.byType(ScanCodePage), findsNothing);
    expect(find.byType(ConnectPage), findsOneWidget);
    expect(codeField(tester), isEmpty);
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);
  });

  testWidgets("skanerlangan kod muddati o'tgan — ulanish ekranida xato va kod ko'rinadi", (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => FakeServer.error(401, ApiErrorCode.activationExpired));
    await pumpApp(tester, server, ['parvozustoz://activate?code=WXYZ0FGHJK']);

    await tester.tap(find.byKey(const Key('connect.scan')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('fake.read.0')));
    await tester.pumpAndSettle();

    expect(find.byType(ConnectPage), findsOneWidget);
    expect(codeField(tester), 'WXYZ-0FG-HJK');
    expect(find.textContaining("Kod muddati o'tgan"), findsOneWidget);
  });

  testWidgets("qo'lda yozilgan kod varaqdagidek guruhlanadi; to'liq bo'lmagani serverga ketmaydi", (tester) async {
    final server = connectingServer();
    await pumpApp(tester, server, const []);

    await tester.enterText(find.byKey(const Key('connect.code')), 'abcd efg');
    expect(codeField(tester), 'ABCD-EFG');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.text(incompleteCodeText), findsOneWidget);
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);

    await tester.enterText(find.byKey(const Key('connect.code')), 'abcdefghjk');
    expect(codeField(tester), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    expect(server.lastBody('POST', '/school/auth/mobile/activate')?['code'], 'ABCD-EFG-HJK');
  });
}
