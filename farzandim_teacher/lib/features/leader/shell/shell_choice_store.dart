// Qobiq tanlovi telefon xotirasida (TZ U52, dizayn D02 «Tanlov eslab qolinadi»): oxirgi ma'lum qobiqlar (`/auth/me` →
// `shells`) va ikki vakolatli xodim tanlagan rejim. Ilova qayta ochilganda qobiq darhol shundan ochiladi — `/me` javobini
// kutmaydi va internetsiz ham to'g'ri qobiq chiqadi. SharedPreferences'da (ilova bilan birga o'chadi); boshqa xodim
// ulansa, eski rejim tashlanadi. Maxfiy narsa yo'q — faqat `TEACHER` / `LEADER`.

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ShellChoiceStore {
  /// SharedPreferences berilmasa — faqat xotirada (testlar; SharedPreferences ochilmagan telefon).
  ShellChoiceStore([this._prefs]) {
    try {
      _staffId = _prefs?.getString(staffKey);
      _shells = _decodeShells(_prefs?.getStringList(shellsKey));
      _mode = _decodeShell(_prefs?.getString(modeKey));
    } on Object catch (error) {
      // Boshqa turdagi yozuv (eski versiya) — bo'sh deb olinadi, keyingi yozishda almashadi.
      debugPrint('ustoz: shell choice unreadable — ${error.runtimeType}');
    }
  }

  static const staffKey = 'parvoz.ustoz.shell.staff.v1';
  static const shellsKey = 'parvoz.ustoz.shell.shells.v1';
  static const modeKey = 'parvoz.ustoz.shell.mode.v1';

  final SharedPreferences? _prefs;
  String? _staffId;
  Set<AppShell>? _shells;
  AppShell? _mode;

  /// Oxirgi `/me` dagi qobiqlar; `null` — hali ma'lum emas.
  Set<AppShell>? get shells => _shells;

  /// Xodim tanlagan rejim; `null` — tanlamagan.
  AppShell? get mode => _mode;

  /// `/me` javobi: qobiqlar yangilanadi; boshqa xodim bo'lsa — oldingi tanlov tashlanadi.
  void rememberShells(String staffId, Set<AppShell> shells) {
    final sameStaff = staffId == _staffId;
    if (sameStaff && setEquals(shells, _shells)) return;
    _staffId = staffId;
    _shells = Set.unmodifiable(shells);
    if (!sameStaff) _mode = null;
    _save();
  }

  void rememberMode(AppShell mode) {
    if (mode == _mode) return;
    _mode = mode;
    _save();
  }

  /// Chiqishda: keyingi ulangan xodim eslab qolingan qobiqni olmaydi (`/me` javobini kutadi).
  void forget() {
    if (_staffId == null && _shells == null && _mode == null) return;
    _staffId = null;
    _shells = null;
    _mode = null;
    _save();
  }

  /// Xotiradagi qiymat darhol, diskka — fonda (xato ilovani to'xtatmaydi: keyingi ochilishda `/me` qayta beradi).
  void _save() {
    final prefs = _prefs;
    if (prefs == null) return;
    final staffId = _staffId;
    final shells = _shells;
    final mode = _mode;
    unawaited(
      Future.wait([
        if (staffId == null) prefs.remove(staffKey) else prefs.setString(staffKey, staffId),
        if (shells == null)
          prefs.remove(shellsKey)
        else
          prefs.setStringList(shellsKey, [for (final s in shells) s.name]),
        if (mode == null) prefs.remove(modeKey) else prefs.setString(modeKey, mode.name),
      ]).catchError((Object error) {
        debugPrint('ustoz: shell choice not saved — ${error.runtimeType}');
        return const <bool>[];
      }),
    );
  }

  static AppShell? _decodeShell(String? value) => AppShell.values.where((shell) => shell.name == value).firstOrNull;

  static Set<AppShell>? _decodeShells(List<String>? values) =>
      values == null ? null : Set.unmodifiable(values.map(_decodeShell).nonNulls);
}

/// `bootstrap()` SharedPreferences bilan beradi; standart (testlar) — faqat xotirada.
final shellChoiceStoreProvider = Provider<ShellChoiceStore>((ref) => ShellChoiceStore());
