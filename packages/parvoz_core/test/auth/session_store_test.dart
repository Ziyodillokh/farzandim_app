import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test("yozish → o'qish → tozalash; bitta kalitda JSON", () async {
    FlutterSecureStorage.setMockInitialValues({});
    final store = SecureSessionStore();

    expect(await store.read(), isNull);
    await store.write(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.secret'));

    final session = await store.read();
    expect(session?.sessionId, 'sid-1');
    expect(session?.refreshToken, 'sid-1.secret');
    expect(await const FlutterSecureStorage().read(key: 'parvoz.session.v1'), '{"sid":"sid-1","rt":"sid-1.secret"}');

    await store.clear();
    expect(await store.read(), isNull);
  });

  test("buzilgan yozuv — sessiya yo'q, qoldiq o'chiriladi", () async {
    FlutterSecureStorage.setMockInitialValues({'parvoz.session.v1': '{"sid": 1'});
    final store = SecureSessionStore();

    expect(await store.read(), isNull);
    expect(await const FlutterSecureStorage().read(key: 'parvoz.session.v1'), isNull);

    FlutterSecureStorage.setMockInitialValues({'parvoz.session.v1': '{"sid":"x"}'});
    expect(await SecureSessionStore().read(), isNull);
  });
}
