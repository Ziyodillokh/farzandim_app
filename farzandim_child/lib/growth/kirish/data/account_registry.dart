// Qurilmadagi akkauntlar (A10). Ikki xil akkaunt bor:
//
//   • Qurilma EGASI — ota-ona juftlagan (oilaviy kod / QR) yoki shu qurilmada
//     birinchi bo'lib kirgan (asosiy qurilma) bola. Tokenlari odatiy
//     kalitlarda: fon isolate'i, joylashuv, ekran vaqti va bloklash faqat
//     shu bola uchun ishlaydi (ota-ona nazorati qurilmaga bog'langan).
//   • MEHMON akkaunt — shu qurilmada login bilan kirgan boshqa bola. Tokenlari
//     `acct_<childId>_` kalitlarida; faqat o'qish/maktab/xabarlar, nazorat yo'q.
//
// Ro'yxat Riverpod'dan TASHQARIDA (ilova ildizi faol akkauntga qarab
// ProviderScope'ni qayta quradi), shuning uchun oddiy ChangeNotifier.

import 'dart:convert';

import 'package:farzandim_child/core/auth/token_storage.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

@immutable
class DeviceAccount {
  const DeviceAccount({
    required this.childId,
    required this.name,
    required this.owner,
    this.login,
    this.className,
    this.deviceKey = false,
    this.sessionId,
    this.lastUsedAt,
  });

  static DeviceAccount? tryFromJson(Object? json) {
    if (json is! Map) return null;
    final id = json['childId'];
    final name = json['name'];
    if (id is! String || id.isEmpty || name is! String) return null;
    return DeviceAccount(
      childId: id,
      name: name,
      owner: json['owner'] == true,
      login: json['login'] is String ? json['login'] as String : null,
      className: json['className'] is String
          ? json['className'] as String
          : null,
      deviceKey: json['deviceKey'] == true,
      sessionId: json['sessionId'] is String
          ? json['sessionId'] as String
          : null,
      lastUsedAt: DateTime.tryParse('${json['lastUsedAt']}'),
    );
  }

  final String childId;
  final String name;

  /// Qurilma egasi (nazorat shu bola uchun).
  final bool owner;

  /// Login (A10 da tanlanganda A02 maydoni oldindan to'ldiriladi).
  final String? login;
  final String? className;

  /// Qurilma kaliti (barmoq izi / yuz) bilan kirish yoqilgan.
  final bool deviceKey;

  /// Login sessiyasi id'si (`session:closed` hodisasini tanish uchun).
  final String? sessionId;
  final DateTime? lastUsedAt;

  DeviceAccount copyWith({
    String? name,
    bool? owner,
    String? login,
    String? className,
    bool? deviceKey,
    String? sessionId,
    DateTime? lastUsedAt,
  }) => DeviceAccount(
    childId: childId,
    name: name ?? this.name,
    owner: owner ?? this.owner,
    login: login ?? this.login,
    className: className ?? this.className,
    deviceKey: deviceKey ?? this.deviceKey,
    sessionId: sessionId ?? this.sessionId,
    lastUsedAt: lastUsedAt ?? this.lastUsedAt,
  );

  Map<String, Object> toJson() => {
    'childId': childId,
    'name': name,
    'owner': owner,
    'login': ?login,
    'className': ?className,
    'deviceKey': deviceKey,
    'sessionId': ?sessionId,
    'lastUsedAt': ?lastUsedAt?.toIso8601String(),
  };
}

/// Mehmon akkaunt tokenlari (egasi — odatiy kalitlar).
TokenStorage guestTokenStorage(String childId) =>
    TokenStorage(keyPrefix: 'acct_${childId}_');

abstract interface class AccountStore {
  Future<String?> read(String key);

  /// `null` — kalit o'chiriladi.
  Future<void> write(String key, String? value);
}

class SecureAccountStore implements AccountStore {
  const SecureAccountStore();

  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
  );

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String? value) => value == null
      ? _storage.delete(key: key)
      : _storage.write(key: key, value: value);
}

/// Sessiya nima uchun yopildi (A12 matni).
enum SessionClosedReason {
  recovered,
  permissions,
  signedInElsewhere,
  signedOut,
  other,
}

/// Server sababi (`SESSION_REVOKED.reason`, `session:closed.reason`,
/// `child:unpaired.reason`) → A12 matni. Noma'lumi — umumiy matn.
SessionClosedReason closedReasonFromWire(String? reason) => switch (reason) {
  'RECOVERED' => SessionClosedReason.recovered,
  'PERMISSIONS_CHANGED' => SessionClosedReason.permissions,
  'SIGNED_IN_ELSEWHERE' => SessionClosedReason.signedInElsewhere,
  'SIGNED_OUT' => SessionClosedReason.signedOut,
  _ => SessionClosedReason.other,
};

class AccountRegistry extends ChangeNotifier {
  AccountRegistry(this._store, {TokenStorage Function(String)? guestTokens})
    : _guestTokens = guestTokens ?? guestTokenStorage;

  /// Ilova bo'ylab yagona ro'yxat (main.dart da `load()` qilinadi).
  static AccountRegistry instance = AccountRegistry(const SecureAccountStore());

  static const _accountsKey = 'g5_accounts_v1';
  static const _activeKey = 'g5_active_account_v1';

  final AccountStore _store;
  final TokenStorage Function(String childId) _guestTokens;

  var _accounts = <DeviceAccount>[];
  String? _activeId;
  SessionClosedReason? _closedNotice;

  List<DeviceAccount> get accounts => List.unmodifiable(_accounts);

  DeviceAccount? get owner => _accounts.where((a) => a.owner).firstOrNull;

  DeviceAccount? get active =>
      _accounts.where((a) => a.childId == _activeId).firstOrNull;

  /// Faol mehmon akkaunt — ildiz ProviderScope shu bola bilan quriladi.
  /// `null`: qurilma egasi (yoki hech kim) faol.
  DeviceAccount? get activeGuest {
    final a = active;
    return a != null && !a.owner ? a : null;
  }

  /// Ko'rsatilishi kerak bo'lgan «Bu qurilmada chiqildi» (A12) sababi.
  SessionClosedReason? get closedNotice => _closedNotice;

  Future<void> load() async {
    try {
      final raw = await _store.read(_accountsKey);
      final decoded = raw == null ? null : jsonDecode(raw);
      _accounts = decoded is List
          ? decoded.map(DeviceAccount.tryFromJson).nonNulls.toList()
          : [];
      _activeId = await _store.read(_activeKey);
    } on Object catch (e) {
      debugPrint('[accounts] o\'qilmadi: ${e.runtimeType}');
      _accounts = [];
      _activeId = null;
    }
    notifyListeners();
  }

  /// Akkauntni qo'shadi yoki yangilaydi; [activate] — darhol faol qiladi.
  Future<void> upsert(DeviceAccount account, {bool activate = false}) async {
    _accounts = [
      for (final a in _accounts)
        if (a.childId != account.childId && !(account.owner && a.owner)) a,
      account.copyWith(lastUsedAt: DateTime.now()),
    ];
    if (activate) _activeId = account.childId;
    await _save();
  }

  /// [childId] akkauntini faol qiladi (`null` — qurilma egasi).
  Future<void> activate(String? childId) async {
    _activeId = childId;
    _accounts = [
      for (final a in _accounts)
        a.childId == childId ? a.copyWith(lastUsedAt: DateTime.now()) : a,
    ];
    await _save();
  }

  /// Mehmon akkauntdan chiqish (tokenlari o'chiriladi). Egasi bu yerda
  /// o'chirilmaydi — u juftlash orqali boshqariladi.
  Future<void> signOutGuest(
    String childId, {
    SessionClosedReason? notice,
  }) async {
    try {
      await _guestTokens(childId).clear();
    } on Object catch (e) {
      debugPrint('[accounts] tokenlar o\'chirilmadi: ${e.runtimeType}');
    }
    _accounts = [
      for (final a in _accounts)
        if (a.childId != childId || a.owner) a,
    ];
    if (_activeId == childId) _activeId = owner?.childId;
    _closedNotice = notice;
    await _save();
  }

  /// Qurilma egasining sessiyasi yopildi (juftlash bekor qilindi).
  Future<void> ownerClosed({SessionClosedReason? notice}) async {
    _accounts = [
      for (final a in _accounts)
        if (!a.owner) a,
    ];
    if (active == null) _activeId = null;
    _closedNotice = notice;
    await _save();
  }

  void clearClosedNotice() {
    if (_closedNotice == null) return;
    _closedNotice = null;
    notifyListeners();
  }

  Future<void> _save() async {
    notifyListeners();
    try {
      await _store.write(
        _accountsKey,
        _accounts.isEmpty
            ? null
            : jsonEncode([for (final a in _accounts) a.toJson()]),
      );
      await _store.write(_activeKey, _activeId);
    } on Object catch (e) {
      debugPrint('[accounts] saqlanmadi: ${e.runtimeType}');
    }
  }
}
