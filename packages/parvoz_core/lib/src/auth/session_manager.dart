// Sessiya boshqaruvchisi (TZ U02–U06): ulanish va zaxira kirish, imzolangan refresh, tozalash. Mijoz qoidalari —
// docs/USTOZ-AUTH-API.md, «POST /auth/mobile/refresh»:
// 1. Bir vaqtda bitta refresh — barcha 401 lar uni kutadi.
// 2. Yangi refresh token avval xavfsiz omborga yoziladi, keyin access token ishlatiladi.
// 3. Har urinishda yangi nonce va imzo; tarmoq uzilsa — saqlangan token bilan keyinroq (server oldingi sirni qabul qiladi).
// 4. Kutish muddati o'tgan so'rov bekor qilinadi, kech kelgan javobi saqlanmaydi.
// Sessiya tugasa (`SESSION_REVOKED` / `EXPIRED` / `DEVICE_SIGNATURE_INVALID`, kalit yo'qolgan) — tozalash va [SessionEnded].
//
// Holatni o'zgartiradigan amallar — ulanish, refresh va tozalash — bitta navbatda bajariladi: ulanish paytida kelgan eski
// sessiyaning tozalash pushi yoki eski refresh'ning `SESSION_REVOKED` javobi yangi sessiya va yangi kalitni o'chirmaydi
// (tozalash navbatda turib, ombordagi sessiyani qayta tekshiradi).

import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:parvoz_core/src/auth/auth_api.dart';
import 'package:parvoz_core/src/auth/refresh_signer.dart';
import 'package:parvoz_core/src/auth/session_store.dart';
import 'package:parvoz_core/src/auth/step_up.dart';
import 'package:parvoz_core/src/config/app_info.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/device/device_key.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/wipe/wipe_coordinator.dart';

/// Ilova holatini o'zgartiradigan hodisalar (router shu oqimni tinglaydi).
@immutable
sealed class SessionEvent {
  const SessionEvent();
}

/// Ulanish yoki zaxira kirish muvaffaqiyatli.
final class SessionStarted extends SessionEvent {
  const SessionStarted({required this.sessionId, required this.me});

  final String sessionId;
  final Map<String, Object?> me;
}

/// Sessiya tugadi, qurilma tozalandi — ulanish ekrani.
final class SessionEnded extends SessionEvent {
  const SessionEnded(this.reason);

  final SessionEndReason reason;
}

/// To'siq (E31) — sessiya saqlanadi.
final class SessionBlocked extends SessionEvent {
  const SessionBlocked(this.code);

  final String code;
}

/// Ilova eski — «Yangilang» ekrani.
final class UpdateRequired extends SessionEvent {
  const UpdateRequired({this.minVersion, this.storeUrl});

  final String? minVersion;
  final String? storeUrl;
}

/// Tozalash qadamlari: avval sessiya tokeni va qurilma kaliti (shu yerda), keyin ilovaniki (kesh, rasmlar) — ilova ularni
/// [SessionManager] yaratilgandan keyin [WipeCoordinator.register] bilan qo'shadi. Fon isolate'ida ham xuddi shunday
/// (u yerdagi push tozalashi ham keshni o'chirsin); xato bergan qadam keyingi [restore] da qayta bajariladi.
class SessionManager {
  SessionManager({
    required AuthApi api,
    required SessionStore store,
    required DeviceKey deviceKey,
    required RefreshSigner signer,
    required ServerClock clock,
    required WipeCoordinator wipe,
    required AppInfo app,
    DateTime Function()? now,
    Duration refreshTimeout = const Duration(seconds: 20),
    Duration nativeTimeout = const Duration(seconds: 10),
    int maxRefreshAttempts = 3,
  }) : _api = api,
       _store = store,
       _deviceKey = deviceKey,
       _signer = signer,
       _clock = clock,
       _wipe = wipe,
       _app = app,
       _now = now ?? DateTime.now,
       _refreshTimeout = refreshTimeout,
       _nativeTimeout = nativeTimeout,
       _maxRefreshAttempts = maxRefreshAttempts,
       _stepUpSigner = StepUpSigner(key: deviceKey, clock: clock) {
    _wipe
      ..register('session', _store.clear)
      ..register('device-key', _deviceKey.delete);
  }

  /// Access token tugashidan shuncha oldin yangilanadi (soat farqi va tarmoq kechikishi uchun zaxira).
  static const _expiryMargin = Duration(seconds: 60);

  final AuthApi _api;
  final SessionStore _store;
  final DeviceKey _deviceKey;
  final RefreshSigner _signer;
  final ServerClock _clock;
  final WipeCoordinator _wipe;
  final AppInfo _app;
  final DateTime Function() _now;
  final Duration _refreshTimeout;
  final Duration _nativeTimeout;
  final int _maxRefreshAttempts;
  final StepUpSigner _stepUpSigner;
  final _events = StreamController<SessionEvent>.broadcast();
  final _queue = _SerialQueue();

  String? _sessionId;
  String? _access;
  DateTime? _accessValidUntil;
  Future<String>? _refreshing;
  Future<AuthGrant>? _signingIn;

  Stream<SessionEvent> get events => _events.stream;

  /// Joriy sessiya ([restore] yoki ulanishdan keyin).
  String? get sessionId => _sessionId;

  /// Ilova ishga tushganda va oldingi planga qaytganda: saqlangan sessiya bormi (tarmoqsiz). Sessiya yo'q bo'lsa —
  /// qoldiqlar tozalanadi (fon isolate'idagi tozalash yoki chala qolgan qadam) va xotirada sessiya bo'lgan bo'lsa
  /// [SessionEnded] chiqadi.
  Future<bool> restore() => _queue.run(() async {
    final stored = await _readStore();
    if (stored != null) {
      _sessionId = stored.sessionId;
      return true;
    }
    final hadSession = _sessionId != null || _access != null;
    _forgetMemory();
    await _wipe.run();
    if (hadSession) _emit(const SessionEnded(SessionEndReason.remoteWipe));
    return false;
  });

  /// Ombordagi sessiya (fon isolate'ida ham to'g'ri — xotiradagi holatga tayanmaydi).
  Future<String?> storedSessionId() async => (await _readStore())?.sessionId;

  /// Panel bergan bir martalik kod bilan ulanish (asosiy yo'l). Takroriy bosish — o'sha so'rov. Rahbar (TZ U52) — 2FA bilan:
  /// birinchi urinish `401 TOTP_REQUIRED` olsa, ilova 6 xonali kodni so'rab [totp] bilan qayta chaqiradi.
  Future<AuthGrant> activate(String code, {String? totp}) =>
      _signInOnce((device) => _api.activate(code, device, totp: totp));

  /// Zaxira kirish: login, parol va 2FA.
  Future<AuthGrant> login(LoginCredentials credentials) => _signInOnce((device) => _api.login(credentials, device));

  /// Qayta tasdiq (TZ U62) sarlavhasi — joriy sessiya, refresh imzolaydigan o'sha qurilma kaliti va server soati bilan.
  Future<String> signStepUp(String method, String path) async {
    final sessionId = _sessionId ?? (await _readStore())?.sessionId;
    if (sessionId == null) throw const SessionEndedFailure(SessionEndReason.notSignedIn);
    return _device(() => _stepUpSigner.sign(sessionId, method, path));
  }

  /// Amal qiladigan access token; yo'q yoki tugayotgan bo'lsa — refresh.
  Future<String> accessToken() async {
    final token = _access;
    final validUntil = _accessValidUntil;
    if (token != null && validUntil != null && _now().isBefore(validUntil)) return token;
    return refresh();
  }

  /// Refresh (bir vaqtda bitta). [staleToken] — 401 olgan so'rov ishlatgan token: shu orada boshqa so'rov yangilab
  /// bo'lgan bo'lsa, qayta refresh qilinmaydi.
  Future<String> refresh({String? staleToken}) {
    final current = _access;
    if (staleToken != null && current != null && current != staleToken) return Future.value(current);
    return _refreshing ??= _queue.run(() => _refresh(current)).whenComplete(() => _refreshing = null);
  }

  /// Serverdagi joriy sessiya yopiladi (imkon bo'lsa, [timeout] ichida), keyin qurilma tozalanadi. [reason] — xodim o'zi
  /// chiqdi yoki ilova qulfi (PIN ko'p marta xato) chiqardi.
  Future<void> signOut({
    Duration timeout = const Duration(seconds: 8),
    SessionEndReason reason = SessionEndReason.signedOut,
  }) async {
    try {
      await () async {
        final sessionId = _sessionId ?? await storedSessionId();
        if (sessionId == null) return;
        final token = await accessToken();
        await _api.revokeSession(sessionId, token);
      }().timeout(timeout);
    } on Object {
      // Tarmoq yo'q, ombor o'qilmadi yoki sessiya allaqachon yopiq — qurilma baribir tozalanadi; serverdagi sessiya
      // muddati bilan tugaydi (qurilma kalitisiz uni ishlatib bo'lmaydi).
    }
    await endSession(reason);
  }

  /// Sessiyani tugatadi va qurilmani tozalaydi. [onlyIfSessionId] — faqat ombordagi sessiya shu bo'lsa (push tozalashi:
  /// kech kelgan eski xabar yangi sessiyani o'chirmaydi). Natija — tozalash bo'ldimi.
  Future<bool> endSession(SessionEndReason reason, {String? onlyIfSessionId}) =>
      _queue.run(() => _end(reason, onlyIfSessionId: onlyIfSessionId));

  /// Oddiy API so'rovlaridagi to'siqlar ham ilova bo'ylab bitta ekranni ochadi.
  void notifyFailure(ApiFailure failure) {
    switch (failure) {
      case BlockedFailure(:final code):
        _emit(SessionBlocked(code));
      case UpdateRequiredFailure(:final minVersion, :final storeUrl):
        _emit(UpdateRequired(minVersion: minVersion, storeUrl: storeUrl));
      default:
        break;
    }
  }

  Future<void> dispose() => _events.close();

  // ── Ichki (navbat ichida) ──────────────────────────────────────────

  Future<AuthGrant> _signInOnce(Future<AuthGrant> Function(DeviceRegistration device) call) =>
      _signingIn ??= _queue.run(() => _signIn(call)).whenComplete(() => _signingIn = null);

  Future<AuthGrant> _signIn(Future<AuthGrant> Function(DeviceRegistration device) call) async {
    final device = DeviceRegistration(
      publicKey: await _device(_deviceKey.publicKey),
      platform: _app.platform.wire,
      name: _app.safeDeviceName,
      appVersion: _app.version,
    );
    final grant = await _reporting(() => call(device));
    final sessionId = grant.sessionId;
    final refreshToken = grant.refreshToken;
    if (sessionId == null || refreshToken == null) throw const ProtocolFailure('sign-in grant without session');
    await _writeStore(StoredSession(sessionId: sessionId, refreshToken: refreshToken));
    _sessionId = sessionId;
    _adoptAccess(grant);
    _emit(SessionStarted(sessionId: sessionId, me: grant.me));
    return grant;
  }

  /// [before] — so'ralgan paytdagi token: navbatda kutganda yangisi paydo bo'lgan bo'lsa (ulanish yoki boshqa refresh),
  /// qayta refresh qilinmaydi.
  Future<String> _refresh(String? before) async {
    final fresh = _access;
    final validUntil = _accessValidUntil;
    if (fresh != null && fresh != before && validUntil != null && _now().isBefore(validUntil)) return fresh;
    final stored = await _readStore();
    if (stored == null) {
      // Sessiya yo'q — hech narsa o'chirilmaydi (ulanish endi boshlanayotgan bo'lishi mumkin; kalit unga kerak).
      _forgetMemory();
      throw const SessionEndedFailure(SessionEndReason.notSignedIn);
    }
    for (var attempt = 1; ; attempt++) {
      final SignedRefresh signed;
      try {
        signed = await _device(() => _signer.sign(stored));
      } on DeviceFailure catch (failure) {
        // Kalit yo'q (masalan, zaxiradan tiklangan telefon) — sessiyani bu qurilmada davom ettirib bo'lmaydi.
        if (failure.code == 'NO_KEY') return _endAndThrow(SessionEndReason.deviceMismatch);
        rethrow;
      }
      final cancel = CancelToken();
      final timer = Timer(_refreshTimeout, () => cancel.cancel('refresh timeout'));
      try {
        final grant = await _reporting(() => _api.refresh(signed, cancelToken: cancel));
        final rotated = grant.refreshToken;
        if (rotated != null) await _writeStore(StoredSession(sessionId: stored.sessionId, refreshToken: rotated));
        _sessionId = stored.sessionId;
        _adoptAccess(grant);
        return grant.accessToken;
      } on RequestFailure catch (failure) {
        final ended = _endReason(failure.code);
        if (ended != null) return _endAndThrow(ended);
        if (!_retry(failure, attempt)) rethrow;
      } finally {
        timer.cancel();
      }
    }
  }

  SessionEndReason? _endReason(String? code) => switch (code) {
    ApiErrorCode.sessionRevoked => SessionEndReason.revoked,
    ApiErrorCode.sessionExpired => SessionEndReason.expired,
    ApiErrorCode.deviceSignatureInvalid => SessionEndReason.deviceMismatch,
    _ => null,
  };

  /// `true` — yangi nonce bilan qayta urinish.
  bool _retry(RequestFailure failure, int attempt) {
    if (attempt >= _maxRefreshAttempts) return false;
    switch (failure.code) {
      case ApiErrorCode.replay:
        return true;
      case ApiErrorCode.clockSkew:
        final serverTime = failure.body['serverTime'];
        if (serverTime is! num) return false;
        _clock.sync(serverTime.toInt());
        return true;
      default:
        return false;
    }
  }

  Future<Never> _endAndThrow(SessionEndReason reason) async {
    await _end(reason);
    throw SessionEndedFailure(reason);
  }

  Future<bool> _end(SessionEndReason reason, {String? onlyIfSessionId}) async {
    final stored = await _readStoreOrNull();
    if (onlyIfSessionId != null && stored?.sessionId != onlyIfSessionId) return false;
    // Tugatadigan narsa yo'q (masalan, refresh sessiyani allaqachon tugatgan, keyin «chiqish») — takroriy hodisa yo'q.
    if (stored == null && _sessionId == null && _access == null) return false;
    _forgetMemory();
    await _wipe.run();
    _emit(SessionEnded(reason));
    return true;
  }

  void _forgetMemory() {
    _sessionId = null;
    _access = null;
    _accessValidUntil = null;
  }

  void _adoptAccess(AuthGrant grant) {
    final lifetime = grant.expiresIn > _expiryMargin ? grant.expiresIn - _expiryMargin : Duration.zero;
    _access = grant.accessToken;
    _accessValidUntil = _now().add(lifetime);
  }

  // ── Qurilma va ombor: vaqt chegarasi bilan (osilib qolgan chip butun ilovani to'xtatmasin) ──

  Future<T> _device<T>(Future<T> Function() operation) async {
    try {
      return await operation().timeout(_nativeTimeout);
    } on TimeoutException {
      throw const DeviceFailure('TIMEOUT');
    } on DeviceKeyException catch (error) {
      throw DeviceFailure(error.code);
    }
  }

  Future<StoredSession?> _readStore() => _storage(_store.read);

  Future<void> _writeStore(StoredSession session) => _storage(() => _store.write(session));

  /// Tozalashda: ombor o'qilmasa ham tozalash davom etadi.
  Future<StoredSession?> _readStoreOrNull() async {
    try {
      return await _readStore();
    } on DeviceFailure {
      return null;
    }
  }

  Future<T> _storage<T>(Future<T> Function() operation) async {
    try {
      return await operation().timeout(_nativeTimeout);
    } on TimeoutException {
      throw const DeviceFailure('STORAGE_TIMEOUT');
    } on PlatformException catch (error) {
      throw DeviceFailure('STORAGE_${error.code}');
    }
  }

  Future<T> _reporting<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on ApiFailure catch (failure) {
      notifyFailure(failure);
      rethrow;
    }
  }

  void _emit(SessionEvent event) {
    if (!_events.isClosed) _events.add(event);
  }
}

/// Amallarni ketma-ket bajaradi (keyingisi oldingisi tugagach boshlanadi; xato navbatni to'xtatmaydi).
final class _SerialQueue {
  Future<void> _last = Future<void>.value();

  Future<T> run<T>(Future<T> Function() action) {
    final previous = _last;
    final done = Completer<void>();
    _last = done.future;
    return previous.then((_) => action()).whenComplete(done.complete);
  }
}
