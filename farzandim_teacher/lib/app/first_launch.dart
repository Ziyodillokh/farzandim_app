// O'rnatilgandan keyingi birinchi ishga tushish: iOS'da Keychain (refresh token va qurilma kaliti) ilova o'chirilgandan
// keyin ham qoladi — qayta o'rnatilgan ilova eski sessiyani jimgina davom ettirmasin, xodim qayta ulanadi
// (docs/USTOZ-AUTH-API.md, «Qurilma kaliti»). Belgi SharedPreferences'da: u ilova bilan birga o'chadi.

import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FirstLaunchGuard {
  FirstLaunchGuard(this._prefs);

  static const markerKey = 'parvoz.ustoz.installed.v1';

  final SharedPreferences _prefs;

  /// Birinchi ishga tushish bo'lsa — tozalaydi. Tozalash to'liq bo'lmasa belgi qo'yilmaydi (keyingi safar qayta).
  Future<bool> purgeIfFirstLaunch(WipeCoordinator wipe) async {
    if (_prefs.getBool(markerKey) ?? false) return false;
    final report = await wipe.run();
    if (report.isClean) await _prefs.setBool(markerKey, true);
    return true;
  }
}
