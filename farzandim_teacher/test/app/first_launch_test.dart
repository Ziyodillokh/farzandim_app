import 'package:farzandim_teacher/app/first_launch.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('birinchi ishga tushishda Keychain qoldiqlari tozalanadi — faqat bir marta', () async {
    SharedPreferences.setMockInitialValues({});
    var wipes = 0;
    final wipe = WipeCoordinator()..register('keychain', () async => wipes++);
    final guard = FirstLaunchGuard(await SharedPreferences.getInstance());

    expect(await guard.purgeIfFirstLaunch(wipe), FirstLaunch.purged);
    expect(await guard.purgeIfFirstLaunch(wipe), FirstLaunch.notFirst);
    expect(wipes, 1);
  });

  test("tozalash chala qolsa belgi qo'yilmaydi — keyingi ishga tushishda qayta", () async {
    SharedPreferences.setMockInitialValues({});
    var attempts = 0;
    final wipe = WipeCoordinator()
      ..register('keychain', () async {
        attempts++;
        if (attempts == 1) throw StateError('locked');
      });
    final prefs = await SharedPreferences.getInstance();

    expect(await FirstLaunchGuard(prefs).purgeIfFirstLaunch(wipe), FirstLaunch.purgeIncomplete);
    expect(prefs.getBool(FirstLaunchGuard.markerKey), isNull);
    expect(await FirstLaunchGuard(prefs).purgeIfFirstLaunch(wipe), FirstLaunch.purged);
    expect(prefs.getBool(FirstLaunchGuard.markerKey), isTrue);
    expect(attempts, 2);
  });
}
