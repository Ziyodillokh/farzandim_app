// ─────────────────────────────────────────────────────────────────────
// OsrmClient — OSRM `/route` so'rovlari (navbat + kesh + xato turlari)
// ─────────────────────────────────────────────────────────────────────
//
// Nega `/route`, `/match` emas: ochiq FOSSGIS serveri `/match` uchun
// 10 tadan ortiq nuqtani "TooBig" bilan RAD ETADI — avvalgi kod 100 tagacha
// yuborardi, shuning uchun yo'lga yopishtirish deyarli hech qachon ishlamas
// va xaritada xom to'g'ri chiziq qolardi. `/route` esa bitta so'rovda
// 100 nuqtani qabul qiladi va har ikki nuqta orasini (leg) KO'CHA bo'ylab
// beradi — siyrak GPS nuqtalar uchun ham aynan kerakli narsa.
//
// Server qoidasi (routing.openstreetmap.de/about.html): "sekundiga ko'pi
// bilan 1 so'rov", "haqiqiy User-Agent". Shu uchun so'rovlar navbatga
// qo'yiladi va natijalar keshlanadi (bir kunni qayta ochish so'rovsiz).

import 'dart:async';
import 'dart:collection';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:farzandim/core/map/map_tiles.dart' show kMapUserAgent;
import 'package:farzandim/features/location/data/services/route_geometry.dart';
import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

/// Ochiq OSRM serveri (FOSSGIS). O'z serverimizga o'tilsa — shu yer.
const String kPublicOsrmBaseUrl = 'https://routing.openstreetmap.de';

/// Mashina uchun yo'nalish cheklovi kengligi (± daraja).
const int kOsrmBearingRange = 60;

/// Marshrut profili — piyoda yoki transport.
enum RoutingProfile {
  foot(server: 'routed-foot', osrmName: 'foot'),
  car(server: 'routed-car', osrmName: 'driving');

  const RoutingProfile({required this.server, required this.osrmName});

  final String server;
  final String osrmName;
}

/// So'rovdagi bitta nuqta.
@immutable
class OsrmWaypoint {
  const OsrmWaypoint(this.point, {required this.radiusM, this.bearing});

  final LatLng point;

  /// Shu radius ichidagi eng yaqin yo'lga yopishadi (metr).
  final double radiusM;

  /// Harakat yo'nalishi (0–359°) — mashina qarama-qarshi tomonga
  /// yopishmasin. `null` — cheklovsiz.
  final int? bearing;
}

/// Ikki ketma-ket nuqta orasidagi yo'l (leg).
@immutable
class OsrmLeg {
  const OsrmLeg({required this.distanceM, required this.geometry});

  /// Yo'l bo'ylab masofa (metr).
  final double distanceM;

  /// Ko'cha bo'ylab chiziq.
  final List<LatLng> geometry;
}

/// So'rov natijasi.
sealed class OsrmOutcome {
  const OsrmOutcome();
}

/// Muvaffaqiyat — har nuqta juftligi uchun bitta [OsrmLeg].
final class OsrmRouted extends OsrmOutcome {
  const OsrmRouted(this.legs);

  final List<OsrmLeg> legs;
}

/// [index]-nuqta yaqinida yo'l topilmadi (radius ichida yo'q).
final class OsrmNoSegment extends OsrmOutcome {
  const OsrmNoSegment(this.index);

  final int? index;
}

/// Server so'rovni rad etdi (NoRoute, InvalidValue va h.k.) —
/// takrorlash bilan o'zgarmaydi.
final class OsrmRejected extends OsrmOutcome {
  const OsrmRejected(this.code);

  final String code;
}

/// Tarmoq yo'q / timeout / limit (429) / server xatosi — vaqtinchalik.
final class OsrmUnavailable extends OsrmOutcome {
  const OsrmUnavailable(this.reason);

  final String reason;
}

/// HTTP qatlami — testda soxtasi beriladi.
typedef OsrmFetch = Future<({int status, Object? body})> Function(Uri uri);

class OsrmClient {
  OsrmClient({
    OsrmFetch? fetch,
    this.baseUrl = kPublicOsrmBaseUrl,
    this.minInterval = const Duration(milliseconds: 1100),
    this.cacheSize = 64,
  }) : _fetch = fetch ?? _dioFetch();

  final String baseUrl;

  /// Ikki so'rov orasidagi minimal vaqt (server qoidasi: ≤ 1 so'rov/s).
  final Duration minInterval;

  /// Nechta javob xotirada saqlanadi (LRU).
  final int cacheSize;

  final OsrmFetch _fetch;
  final LinkedHashMap<String, OsrmOutcome> _cache = LinkedHashMap();
  Future<void> _queue = Future<void>.value();
  DateTime? _lastRequestAt;

  /// Nuqtalar orqali ko'cha bo'ylab marshrut.
  Future<OsrmOutcome> route(
    RoutingProfile profile,
    List<OsrmWaypoint> waypoints,
  ) async {
    if (waypoints.length < 2) return const OsrmRejected('TooFew');
    final uri = buildRouteUri(baseUrl, profile, waypoints);
    final key = uri.toString();

    final cached = _cache.remove(key);
    if (cached != null) {
      _cache[key] = cached; // LRU: eng so'nggi ishlatilgan oxirga
      return cached;
    }

    await _throttle();
    final ({int status, Object? body}) res;
    try {
      res = await _fetch(uri);
    } on Object catch (e) {
      debugPrint("OsrmClient: so'rov bajarilmadi — $e");
      return OsrmUnavailable('$e');
    }
    // Server javob berdi — tushunarsiz javob "offline" emas, rad etilgan.
    OsrmOutcome outcome;
    try {
      outcome = parseRouteResponse(res.status, res.body);
    } on Object catch (e) {
      debugPrint('OsrmClient: javob tushunarsiz — $e');
      outcome = const OsrmRejected('BadResponse');
    }
    // Vaqtinchalik xato keshlanmaydi — keyingi ochilishda qayta urinamiz.
    if (outcome is! OsrmUnavailable) _remember(key, outcome);
    return outcome;
  }

  void _remember(String key, OsrmOutcome outcome) {
    _cache[key] = outcome;
    while (_cache.length > cacheSize) {
      _cache.remove(_cache.keys.first);
    }
  }

  /// So'rovlarni navbat bilan, [minInterval] oralig'ida chiqaradi.
  Future<void> _throttle() {
    final turn = _queue.then((_) async {
      final last = _lastRequestAt;
      if (last != null) {
        final wait = minInterval - DateTime.now().difference(last);
        if (wait > Duration.zero) await Future<void>.delayed(wait);
      }
      _lastRequestAt = DateTime.now();
    });
    _queue = turn;
    return turn;
  }

  static OsrmFetch _dioFetch() {
    final dio = Dio(
      BaseOptions(
        connectTimeout: const Duration(seconds: 8),
        receiveTimeout: const Duration(seconds: 10),
        // Brauzer User-Agent'ni o'zgartirishga ruxsat bermaydi.
        headers: kIsWeb ? null : {'User-Agent': kMapUserAgent},
        // 4xx (NoSegment/NoRoute) — JSON javob, xato emas.
        validateStatus: (s) => s != null && s < 500,
      ),
    );
    return (uri) async {
      final res = await dio.getUri<Object?>(uri);
      return (status: res.statusCode ?? 0, body: res.data);
    };
  }
}

/// `/route` so'rov manzili.
///
/// `overview=false&steps=true` — har leg o'z chizig'i bilan keladi (leg
/// bo'yicha tekshirish uchun shart). `continue_straight=false` — nuqtada
/// orqaga burilishga ruxsat (aks holda kvartal atrofida soxta aylanma).
@visibleForTesting
Uri buildRouteUri(
  String baseUrl,
  RoutingProfile profile,
  List<OsrmWaypoint> waypoints,
) {
  final coords = waypoints
      .map(
        (w) =>
            '${w.point.longitude.toStringAsFixed(6)},'
            '${w.point.latitude.toStringAsFixed(6)}',
      )
      .join(';');
  final radiuses = waypoints.map((w) => w.radiusM.round()).join(';');
  final hasBearing = waypoints.any((w) => w.bearing != null);
  final bearings = hasBearing
      ? '&bearings=${waypoints.map(_bearingParam).join(';')}'
      : '';
  return Uri.parse(
    '$baseUrl/${profile.server}/route/v1/${profile.osrmName}/$coords'
    '?overview=false&steps=true&geometries=polyline6'
    '&continue_straight=false&radiuses=$radiuses$bearings',
  );
}

String _bearingParam(OsrmWaypoint w) =>
    w.bearing == null ? '' : '${w.bearing},$kOsrmBearingRange';

/// OSRM javobini [OsrmOutcome]ga aylantiradi. Hech qachon throw qilmaydi.
@visibleForTesting
OsrmOutcome parseRouteResponse(int status, Object? body) {
  if (status == 429) return const OsrmUnavailable('rate-limited');
  final json = _asMap(body);
  if (json == null) return OsrmUnavailable('HTTP $status');
  final code = json['code'];
  if (code == 'NoSegment') {
    final message = json['message'];
    final match = message is String
        ? RegExp(r'coordinate (\d+)').firstMatch(message)
        : null;
    return OsrmNoSegment(match == null ? null : int.tryParse(match[1]!));
  }
  if (code != 'Ok') return OsrmRejected(code is String ? code : 'Unknown');

  final routes = json['routes'];
  if (routes is! List || routes.isEmpty) return const OsrmRejected('NoRoute');
  final first = routes.first;
  final legs = first is Map ? first['legs'] : null;
  if (legs is! List) return const OsrmRejected('BadResponse');
  final parsed = <OsrmLeg>[];
  for (final leg in legs) {
    final distance = leg is Map ? leg['distance'] : null;
    final steps = leg is Map ? leg['steps'] : null;
    if (distance is! num || steps is! List) {
      return const OsrmRejected('BadResponse');
    }
    final geometry = <LatLng>[];
    for (final step in steps) {
      final g = step is Map ? step['geometry'] : null;
      if (g is String) geometry.addAll(decodePolyline6(g));
    }
    parsed.add(
      OsrmLeg(
        distanceM: distance.toDouble(),
        geometry: dedupeConsecutive(geometry),
      ),
    );
  }
  return OsrmRouted(parsed);
}

Map<String, dynamic>? _asMap(Object? body) {
  if (body is Map<String, dynamic>) return body;
  if (body is Map) return body.cast<String, dynamic>();
  if (body is String) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) return decoded.cast<String, dynamic>();
    } on FormatException {
      return null;
    }
  }
  return null;
}
